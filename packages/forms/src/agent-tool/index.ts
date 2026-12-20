import { issuePath } from '../engine/submission-schema.js';
import { withJsonSchema } from '../json-schema/submission-json-schema.js';
import { getElementChildren } from '../lib/element-children.js';
import { createArrayRowDefault, usesScalarArrayItem } from '../lib/field-scope.js';
import { loggableError, logger } from '../lib/logger.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import { isWithin } from '../state-container/value-tree.js';
import { sameContent } from '../lib/same-content.js';
import { buildSubmissionShape, type ArrayShape, type SubmissionShape } from '../lib/submission-shape.js';
import type { JSONSchemaObject } from '../lib/standard-json-schema.js';
import type { FormRuntime, SubmitOutcome } from '../runtime/index.js';
import { issueText } from '../state-container/issue-text.js';
import { FORM_ROOT } from '../state-container/types.js';
import type { FormStateIssue, FormSubmissionIssue } from '../state-container/types.js';

/** What the page hands `execute` besides the input. */
interface AgentToolExecuteOptions {
	/** Aborted when the agent cancels the call. */
	readonly signal: AbortSignal;
}

/** The MCP shape of a tool result: what the agent reads. */
export interface FormAgentToolResult {
	readonly content: readonly [{ readonly type: 'text'; readonly text: string }];
}

interface ModelContext {
	registerTool(
		tool: {
			name: string;
			description: string;
			inputSchema: JSONSchemaObject;
			execute(input: unknown, options: AgentToolExecuteOptions): Promise<FormAgentToolResult>;
		},
		options: { signal: AbortSignal },
	): unknown;
}

/** The text of an issue for the form at `field.path`; `undefined` or an empty text says nothing worth showing. */
export type FormAgentIssueFormatter = (
	issue: FormStateIssue | FormSubmissionIssue,
	field: { readonly path: string },
) => string | undefined;

/** What {@link registerFormAgentTool} registers a form with. */
export interface FormAgentToolOptions {
	/** Unique among the page's tools; the browser rejects a duplicate. */
	name: string;
	description: string;
	/**
	 * Submits the form after filling it, for a form that only reads or changes something low risk and reversible.
	 *
	 * @remarks Without it the tool fills the form and reports that it waits for the user to submit, so a person confirms. Default: `false`.
	 */
	autoSubmit?: boolean;
	/**
	 * The form's own issue formatter, such as the one `useFormContext()` or `FormController` gives.
	 *
	 * @remarks Default: the engine's. An issue with no text from either is reported by its own `message`, then its `type` and its `params`.
	 */
	formatIssue?: FormAgentIssueFormatter;
}

const text = (value: string): FormAgentToolResult => ({ content: [{ type: 'text', text: value }] });

interface Write {
	readonly path: string;
	readonly shape: SubmissionShape;
	readonly value: unknown;
}

/** Whether the user cannot change what a field or a list holds, so an agent does not either. */
const isReadOnly = (shape: SubmissionShape): boolean => shape.kind !== 'object' && shape.element.readOnly === true;

/** The writes that put `value` into the container: a leaf field takes its whole value, a list its whole rows, a read-only one nothing. */
function collectWrites(shape: SubmissionShape, value: unknown, path: string, writes: Write[]): void {
	if (shape.kind === 'object') {
		if (!isPlainObject(value)) return;
		for (const [key, child] of Object.entries(shape.fields)) {
			if (Object.hasOwn(value, key) && value[key] !== undefined) {
				collectWrites(child, value[key], path === '' ? key : `${path}.${key}`, writes);
			}
		}
		return;
	}
	if (!isReadOnly(shape)) writes.push({ path, shape, value });
}

/** What of a value an agent can write: all but what the read-only fields in it hold. */
function writable(shape: SubmissionShape, value: unknown): unknown {
	if (isReadOnly(shape)) return undefined;
	if (shape.kind === 'field') return value;
	if (shape.kind === 'array') return Array.isArray(value) ? value.map((row) => writable(shape.row, row)) : value;
	if (!isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(shape.fields).flatMap(([key, child]) => {
			const own = writable(child, value[key]);
			return own === undefined ? [] : [[key, own]];
		}),
	);
}

/**
 * The rows of `next` with what the held rows they stand for have in their read-only fields.
 *
 * @remarks
 * An agent sends no row id, so a row is recognised by what it can write. Held rows with those values go to the rows that
 * have them in order, when as many are written as are held. Otherwise a row takes their read-only values only if they all
 * hold the same ones. A row that is new, that the agent changed, or that cannot be told from one holding other read-only
 * values starts them from the row's defaults: no row is ever given what another one holds.
 */
function keepRows(shape: ArrayShape, next: readonly unknown[], current: unknown): unknown[] {
	const held: readonly unknown[] = Array.isArray(current) ? current : [];
	const heldAs = held.map((row) => writable(shape.row, row));
	const nextAs = next.map((row) => writable(shape.row, row));
	const children = (getElementChildren(shape.element) ?? []) as object[];
	const fresh = createArrayRowDefault(shape.element, usesScalarArrayItem(shape.element, children));
	return next.map((row, index) => {
		const alike = (other: unknown): boolean => sameContent(other, nextAs[index]);
		const made = held.filter((_, at) => alike(heldAs[at])).map((one) => keepReadOnly(shape.row, row, one));
		if (made.length === nextAs.filter(alike).length) return made[nextAs.slice(0, index).filter(alike).length];
		return made.length > 0 && made.every((one) => sameContent(one, made[0]))
			? made[0]
			: keepReadOnly(shape.row, row, fresh);
	});
}

/** `next` with what `current` holds in its read-only fields, so writing it leaves them as they were. */
function keepReadOnly(shape: SubmissionShape, next: unknown, current: unknown): unknown {
	if (isReadOnly(shape)) return current;
	if (shape.kind === 'field') return next;
	if (shape.kind === 'array') return Array.isArray(next) ? keepRows(shape, next, current) : next;
	if (!isPlainObject(next)) return next;
	const kept = Object.entries(shape.fields).map(([key, child]) => [
		key,
		keepReadOnly(child, next[key], isPlainObject(current) ? current[key] : undefined),
	]);
	return Object.fromEntries(
		Object.entries({ ...next, ...Object.fromEntries(kept) }).filter(([, value]) => value !== undefined),
	);
}

/** The text of one issue: what {@link issueText} gives, else the issue's type and params, which an agent can still act on. */
function agentIssueText(
	issue: FormStateIssue | FormSubmissionIssue,
	path: string,
	formatIssue: FormAgentIssueFormatter | undefined,
): string {
	const text = issueText(issue, path, formatIssue);
	if (text) return text;
	return issue.params && Object.keys(issue.params).length > 0
		? `${issue.type} ${JSON.stringify(issue.params)}`
		: issue.type;
}

function describeErrors(runtime: FormRuntime, formatIssue: FormAgentIssueFormatter | undefined): string[] {
	const lines = Object.entries(runtime.container.getSnapshot().errors).map(([path, error]) => {
		const reasons = [...new Set(error.all.map((issue) => agentIssueText(issue, path, formatIssue)))];
		return `- ${path === FORM_ROOT ? 'form' : path}: ${reasons.join('; ')}`;
	});
	for (const failure of runtime.getSnapshot().submission.failures) {
		lines.push(`- form: ${agentIssueText(failure, FORM_ROOT, formatIssue)}`);
	}
	return lines;
}

function reportOutcome(
	outcome: SubmitOutcome,
	runtime: FormRuntime,
	formatIssue: FormAgentIssueFormatter | undefined,
): string {
	switch (outcome) {
		case 'submitted':
			return 'The form was submitted.';
		case 'invalid':
		case 'failed': {
			const lines = describeErrors(runtime, formatIssue);
			return `The form was not submitted. Fix these and call the tool again:\n${lines.join('\n')}`;
		}
		case 'overtaken':
			return 'The form changed while it was checked, so it was not submitted. Call the tool again.';
		case 'busy':
			return 'The form is busy with another submission. Call the tool again in a moment.';
		default:
			return `The form could not be submitted (${outcome}). The values were filled in.`;
	}
}

/**
 * Submits, again after each step it moves past, and says whether the submission started its actions.
 *
 * @remarks
 * `'cancelled'` alone does not say so: an unmount ends a submission `'cancelled'` even while its `onSubmit` runs.
 */
async function submitThrough(
	runtime: FormRuntime,
	signal: AbortSignal,
): Promise<{ readonly outcome: SubmitOutcome; readonly started: boolean }> {
	let started = false;
	const unsubscribe = runtime.subscribe(() => {
		started ||= runtime.getSnapshot().submission.status === 'submitting';
	});
	try {
		let outcome: SubmitOutcome = 'moved';
		for (let step = 0; step <= runtime.getSnapshot().steps.length && outcome === 'moved'; step += 1) {
			outcome = await runtime.submit({ signal });
		}
		return { outcome, started };
	} finally {
		unsubscribe();
	}
}

/** The row ids of the list at `path` and of every list in its rows: none for a field that holds no list. */
const rowsAt = (container: FormRuntime['container'], path: string): Record<string, unknown> =>
	Object.fromEntries(Object.entries(container.getSnapshot().rowIds).filter(([list]) => isWithin(list, path)));

/**
 * Writes `entries` as one change and returns the function that takes it back.
 *
 * @remarks
 * Taking it back writes, as one change, what a path held before and whose its field was (the snapshot's `owned`). It does
 * so only for a path that still holds what was written here, a list in the rows it was given: one changed since is left
 * as it is, rows made anew that read the same included. Once the form was reset it does nothing. The paths are those of {@link collectWrites}, fields and whole lists, none through a row, so no value
 * can land in another row; a list it gives back has new rows.
 */
function writeUndoably(
	container: FormRuntime['container'],
	entries: readonly { readonly path: string; readonly value: unknown }[],
): () => void {
	const { generation, owned } = container.getSnapshot();
	const before = entries.map(({ path }) => ({
		path,
		value: container.getValue(path),
		owned: owned?.includes(path) === true,
	}));
	container.write(entries);
	const rows = entries.map(({ path }) => rowsAt(container, path));
	return () => {
		if (container.getSnapshot().generation !== generation) return;
		const stands = ({ path }: { readonly path: string }, at: number): boolean =>
			sameContent(container.getValue(path), entries[at]!.value) && sameContent(rowsAt(container, path), rows[at]);
		container.write(before.filter(stands));
	};
}

/**
 * Registers a rendered form as a WebMCP tool, so a browser agent can fill it and, when the page allows, submit it.
 *
 * @param runtime - The form's runtime, which the renderer binding hands over (`useFormRuntime()` in React, `FormController` in Radiant).
 * @returns The function that unregisters the tool, by aborting the signal it registered with. Calling it again does nothing.
 * @experimental
 *
 * @remarks
 * WebMCP is an Origin Trial and its API may change. Nothing else in the package imports this entry.
 * It does nothing on the server and where the browser has no `document.modelContext`.
 *
 * A field or a list that is `readOnly` is marked so in that schema and is never written, in the rows of a list too, so
 * an agent cannot change what the user cannot, nor make a field that follows a derivation dirty.
 *
 * The input schema is the JSON Schema of the runtime's `submissionSchema`, which describes each field by its label and
 * help text, and it throws when a value schema has no JSON Schema. `execute` first checks the input
 * against the same schema without requiring any key, so a value of the wrong type is refused before it reaches the form. It then writes the values into
 * the form's container as one change, the way a person's edits arrive, and, when `autoSubmit` is set, runs `runtime.submit()`: the same
 * validation, constraints, value check, actions and `onSubmit` as a human submit. In a wizard it submits again after each
 * step it moves past, so the answers fill the steps they make active and a skipped step's values are not submitted.
 * A refused submission returns its issues as text, worded by the form's formatter, so the agent can retry.
 *
 * A call whose signal is aborted before it writes changes nothing. One aborted while the form is checked gives up the
 * submission it started, without waiting for a derived default or bound options, takes its write back where it still
 * stands, so what was changed since is left alone and nothing is taken back once the form was reset, and goes back to
 * the step the user was on, never forward, since that would check the steps again; so it submits nothing. It does all of
 * that as soon as it is aborted, however long a rule or a step action still takes. It does not wait for the actions of
 * the step change back, so the form may still be on its way there when the call ends. A submission or a step change the
 * user started is left alone. Once the actions and `onSubmit` of a submission have started it runs to its end, and
 * nothing is taken back. Errors recorded before the call was aborted stay.
 */
export function registerFormAgentTool(runtime: FormRuntime, options: FormAgentToolOptions): () => void {
	if (typeof document === 'undefined') return () => {};
	const modelContext = (document as Document & { modelContext?: ModelContext }).modelContext;
	if (!modelContext) return () => {};

	const { name, description, autoSubmit = false } = options;
	const formatIssue = options.formatIssue ?? runtime.formatIssue;
	const submission = runtime.submissionSchema;
	const shape = buildSubmissionShape(runtime.config.steps);
	const inputSchema = { ...withJsonSchema(submission)['~standard'].jsonSchema.input({ target: 'draft-2020-12' }) };

	const execute = async (input: unknown, { signal }: AgentToolExecuteOptions): Promise<FormAgentToolResult> => {
		if (signal.aborted) return text('The call was cancelled before the form was changed.');

		const checked = submission.partial['~standard'].validate(input);
		if (checked.issues) {
			const lines = checked.issues.map((issue) => `- ${issuePath(issue) || 'input'}: ${issue.message}`);
			return text(`The input does not match the form, so nothing was filled in:\n${lines.join('\n')}`);
		}

		const { container } = runtime;
		const startStep = runtime.getSnapshot().current;
		const writes: Write[] = [];
		collectWrites(shape, checked.value, '', writes);
		const undo = writeUndoably(
			container,
			writes.map(({ path, shape: field, value }) => ({
				path,
				value: keepReadOnly(field, value, container.getValue(path)),
			})),
		);

		if (!autoSubmit) {
			return text('The form is filled in and waits for the user to review and submit it.');
		}

		const { outcome, started } = await submitThrough(runtime, signal);
		if (signal.aborted && outcome === 'cancelled' && !started) {
			undo();
			const order = runtime.getSnapshot().steps.map(({ id }) => id);
			if (order.indexOf(startStep) < order.indexOf(runtime.getSnapshot().current)) {
				runtime
					.goTo(startStep)
					.catch((error: unknown) =>
						logger.error('Going back after a cancelled call failed', { error: loggableError(error) }),
					);
			}
			return text('The call was cancelled, so the form was put back as the user had it.');
		}
		return text(reportOutcome(outcome, runtime, formatIssue));
	};

	const controller = new AbortController();
	void (async () => {
		try {
			await modelContext.registerTool({ name, description, inputSchema, execute }, { signal: controller.signal });
		} catch (error) {
			if (!controller.signal.aborted) {
				logger.error(`Could not register the agent tool "${name}".`, { error: loggableError(error) });
			}
		}
	})();
	return () => controller.abort();
}
