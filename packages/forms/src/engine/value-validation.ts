import { evaluateConstraints } from '../constraints/constraint-evaluator.js';
import {
	expandContainerParentPaths,
	expandFieldTemplatePaths,
	getValueAtPath,
	withoutValueAt,
} from '../lib/path-values.js';
import { getElementName, listTemplatePaths, walkNamedElements } from '../lib/field-scope.js';
import { frozenCopy } from '../lib/frozen-copy.js';
import { countsFalseAsUnanswered, elementValueSchema, getElementContainerKind } from '../lib/normalized-form-config.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import { choiceListCeiling } from '../lib/choice-list-ceiling.js';
import { MAX_LIST_ISSUES, boundsOf, isUnset } from './submission-schema.js';
import type { BoundValueSchemas } from '../state-container/types.js';
import type { ReadonlyConstraint } from '../schemas/base-field.js';
import {
	createValidationContext,
	createZodSchemaFromRules,
	getValidationRulesForElement,
	isFieldRequired,
} from '../schemas/validation/utils.js';
import type { AsyncAnswerCache, BaseValidationRule, CheckSignal, RequiredRule } from '../schemas/validation/types.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import { debounceApart, type DebounceScope } from '../lib/debounce.js';
import {
	REPORTED_PARAMS,
	REPORTED_TEXT,
	ValidationSuperseded,
	ValidationUnavailable,
} from '../schemas/validation/errors.js';
import { validateOnce } from '../lib/validate-once.js';
import * as z from 'zod/mini';

/** The read-only element shape used to resolve participation and validate values. */
export interface ValidationElement {
	readonly name?: string;
	readonly id?: string;
	readonly elements?: readonly ValidationElement[];
	readonly $type?: string;
	readonly rules?: readonly BaseValidationRule[];
	readonly constraints?: readonly ReadonlyConstraint[];
	/** Authored `disabled`: a disabled field takes no part in validation. */
	readonly disabled?: boolean;
}
export type ValidationElementTree = ReadonlyArray<ValidationElement>;
/** The read-only step shape used by the form state container and value validation. */
export interface ValidationStep {
	readonly id?: string;
	readonly elements: readonly ValidationElement[];
	/** `show` and `hide` constraints on earlier steps' fields: a step they hide is skipped. */
	readonly constraints?: readonly ReadonlyConstraint[];
}

export interface EffectiveRulesInput {
	element: ValidationElement;
	fieldPath: string;
	values: Record<string, unknown>;
	registry: ValidationRegistry;
	/** Set when a `require` constraint of a container around the field holds. */
	inheritedRequired?: boolean;
	/**
	 * Whether the field's own `require` constraint holds, when the caller already resolved it in order with {@link resolveParticipation}.
	 *
	 * @remarks Evaluated from the field's constraints against `values` when omitted.
	 */
	requiredByConstraint?: boolean;
}

export interface ValidateFieldValueInput extends EffectiveRulesInput {
	value: unknown;
	/** The derivations the element's props are bound to, which its value is checked against: see {@link BoundValueSchemas}. */
	bound?: Pick<BoundValueSchemas, 'settled'>;
	/**
	 * Keyed async validation state for this caller's form lifetime.
	 *
	 * @remarks Required: a fresh scope per call delays debounced rules without coalescing them.
	 */
	debounceScope: DebounceScope;
	/** The answers of the async rules for this caller's form lifetime; an empty one when omitted. */
	answerCache?: AsyncAnswerCache;
	/**
	 * Ends the check's requests when it aborts: see {@link ValidationContext.signal}.
	 *
	 * @remarks A rule that fails because the signal aborted is reported `superseded`, not as a failure to run. A function
	 * makes the signal when a rule first reads it, so a field with only synchronous rules never makes one.
	 */
	signal?: CheckSignal;
}

export interface ValidateFormValuesInput {
	/** The form's steps: a skipped step's fields take no part, as hidden fields do not. */
	steps: readonly ValidationStep[];
	values: Record<string, unknown>;
	registry: ValidationRegistry;
	/**
	 * Limits validation to these paths, and to the paths below them unless `exactNames` is set.
	 *
	 * @remarks Omitted, every field is validated; an empty list validates nothing, as `validate([])` of the form state container does.
	 */
	names?: readonly string[];
	/** Match `names` as whole paths: a field below a named container is not validated. */
	exactNames?: boolean;
	/**
	 * Keyed async validation state for this caller's form lifetime; see `ValidateFieldValueInput`.
	 *
	 * @remarks
	 * Calls given one scope never share an answer: a call replaces the debounced checks an earlier one still waits for,
	 * whose fields are then `superseded`. A server makes a scope for each request, so no request replaces another's.
	 */
	debounceScope: DebounceScope;
}

/** Whether a failed rule blocks the form (`error`) or only advises (`warning`). */
export type ValidationSeverity = 'error' | 'warning';

/**
 * One rule a value fails, with what a translation needs to say so.
 *
 * @remarks
 * `type` is the rule's `$type`, `ruleId` the author's stable name for that rule and `params` the options its
 * registration exposes (`{ minLength: 8 }`), so a message is composed from the issue and not parsed out of
 * the text. `message` is only the text the author wrote on the rule: the schema library's generic text is
 * never used. A rule reports one issue however many checks its schema runs.
 */
export interface ValidationIssue {
	readonly type: string;
	readonly ruleId?: string;
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
	readonly severity: ValidationSeverity;
}

/**
 * A rule that could not run: its schema could not be built, or it threw while checking the value.
 *
 * @remarks
 * Not a field error. The value is neither valid nor invalid as far as this rule goes, and the cause is
 * the author's or the integration's to fix. `path` and `ruleType` say where; `cause` is what was thrown.
 */
export class FormValidationFailure extends Error {
	readonly path: string;
	readonly ruleType: string;
	readonly ruleId?: string;
	/** `'unavailable'` when the service the rule asks could not answer, else `'error'`. */
	readonly reason: 'unavailable' | 'error';

	constructor(path: string, rule: { readonly $type: string; readonly id?: string }, cause: unknown) {
		const reason = cause instanceof Error ? cause.message : String(cause);
		super(`Validation rule '${rule.$type}' could not run for '${path}': ${reason}`, { cause });
		this.name = 'FormValidationFailure';
		this.path = path;
		this.ruleType = rule.$type;
		this.reason = cause instanceof ValidationUnavailable ? 'unavailable' : 'error';
		if (rule.id !== undefined) this.ruleId = rule.id;
	}
}

/**
 * What validating one field found: the rules it fails, in rule order, and the rules that could not run.
 *
 * @remarks
 * `superseded` is set when a rule's check was replaced by a later one before it ran: the field was not
 * fully checked, so it is neither valid nor invalid and a caller must not decide on it. It is state, not an issue.
 */
export interface FieldValidationResult {
	readonly issues: readonly ValidationIssue[];
	readonly failures: readonly FormValidationFailure[];
	readonly superseded: boolean;
}

/** What a validation found, by the dotted path of the field; a container has its own entry. Only paths with something to report appear. */
export interface FormValidationOutcome {
	readonly issues: Readonly<Record<string, readonly ValidationIssue[]>>;
	readonly failures: Readonly<Record<string, readonly FormValidationFailure[]>>;
	/** The paths a rule of which was replaced by a later check before it ran: not decided either way. */
	readonly superseded: readonly string[];
	/**
	 * The paths that took no part in the verdict: those of a list past its `maxItems`, and of rows after the
	 * {@link MAX_LIST_ISSUES} rows with an error a list reports, which were not read or whose error was left out. A caller
	 * leaves what it knew of them as it was. A path that was checked and found no error is never here.
	 */
	readonly skipped: readonly string[];
}

interface FieldElementPath {
	readonly element: ValidationElement;
	readonly fieldPath: string;
	readonly hasChildren: boolean;
}

function expandContainerTemplatePaths(
	values: Record<string, unknown>,
	templatePath: string,
	lists: ReadonlySet<string>,
): string[] {
	const segments = templatePath.split('.');
	if (segments.length === 1) {
		return [templatePath];
	}

	const containerName = segments[segments.length - 1];
	const parentPath = segments.slice(0, -1).join('.');
	if (!containerName) {
		return [templatePath];
	}

	return expandContainerParentPaths(values, parentPath, lists).map((fieldPath) => `${fieldPath}.${containerName}`);
}

function expandArrayItemPaths(
	values: Record<string, unknown>,
	templatePath: string,
	depth: number,
	lists: ReadonlySet<string>,
): string[] {
	let paths = expandContainerTemplatePaths(values, templatePath, lists);
	for (let level = 0; level < depth; level += 1) {
		paths = paths.flatMap((path) => {
			const value = getValueAtPath<unknown[]>(values, path);
			return Array.isArray(value) ? Array.from({ length: value.length }, (_, index) => `${path}.${index}`) : [];
		});
	}
	return paths;
}

/**
 * Whether `path` is one of `names`, or below one unless `exact`.
 *
 * @remarks `''` names the whole form, as a container's paths read it, so a write of the whole tree validates every field.
 */
function pathIsRequested(path: string, names?: readonly string[], exact = false): boolean {
	if (!names) {
		return true;
	}

	return names.some((name) => path === name || (!exact && (name === '' || path.startsWith(`${name}.`))));
}

/**
 * The rendered paths of the named elements, each template expanded over the live rows of the lists above it.
 *
 * @remarks A list with no rows, whose value is an empty array or not an array at all, gives nothing below it a path,
 * so its own path is the only one it reports at.
 */
export function fieldElementPathsFor(
	elements: ValidationElementTree,
	values: Record<string, unknown>,
	fallbackToId = false,
): FieldElementPath[] {
	const nodes = walkNamedElements(elements, '', fallbackToId);
	const lists = listTemplatePaths(nodes);
	return nodes.flatMap(({ path, element, hasChildren, arrayItemDepth }) => {
		const paths = arrayItemDepth
			? expandArrayItemPaths(values, path, arrayItemDepth, lists)
			: hasChildren
				? expandContainerTemplatePaths(values, path, lists)
				: expandFieldTemplatePaths(values, path, lists);
		return paths.map((fieldPath) => ({ element, fieldPath, hasChildren }));
	});
}

/**
 * Lists the named paths in a step, expanding field templates for each live array row.
 *
 * @remarks
 * Container paths stay whole so their own rules can be validated, while leaf
 * paths such as `contacts.email` expand to the rendered `contacts.0.email` paths.
 */
export function collectStepFieldPaths(
	step: ValidationStep | undefined,
	values: Record<string, unknown> = {},
): string[] {
	const paths = fieldElementPathsFor(step?.elements ?? [], values).map(({ fieldPath }) => fieldPath);

	return [...new Set(paths)];
}

/**
 * Resolves authored rules and adds a required rule when a `require` constraint holds.
 *
 * @remarks
 * Constraint references use the rendered path, so each row of an array evaluates
 * against its own sibling values.
 */
export function effectiveRulesFor({
	element,
	fieldPath,
	values,
	registry,
	inheritedRequired = false,
	requiredByConstraint,
}: EffectiveRulesInput): BaseValidationRule[] {
	const rules = getValidationRulesForElement<BaseValidationRule>(element, registry) ?? [];
	const isRequired =
		isFieldRequired(rules) ||
		inheritedRequired ||
		(requiredByConstraint ??
			evaluateConstraints({ constraints: element.constraints, values, fieldPath }).isRequired);

	if (!isRequired || isFieldRequired(rules)) {
		return [...rules];
	}

	const requiredRule: RequiredRule = { $type: 'required' };
	return [requiredRule, ...rules];
}

/** What a rule reports when its check was replaced before it ran. */
const SUPERSEDED = Symbol('superseded');

/** The `type` of a field's value-schema issue, which the submission's form-level failure for the same refusal has too. */
const VALUE_MISMATCH = 'valueMismatch';

/**
 * What the element's value schema (its registration's `value`) says about a field's value: an issue, a failure when
 * the schema could not run, or `undefined` when it accepts the value or does not run.
 *
 * @remarks
 * It runs on the value as the submission schema does: an unset value (absent, `''` or `null`) skips it unless the
 * field is required. The issue is `{ type: 'valueMismatch', params? }` from the first issue the schema reports, as a
 * rule reports one issue: a `params` record on that issue (a Zod refinement's) is kept for the issue formatter. It
 * carries no `message`: the schema's text is the schema library's or the contract's, in one language and in no
 * author's words, so the form's formatter words the issue by `type` and `params`. An element no engine normalized
 * carries no value schema.
 */
async function checkValueSchema(
	element: ValidationElement,
	value: unknown,
	fieldPath: string,
	required: boolean,
	bound?: Pick<BoundValueSchemas, 'settled'>,
): Promise<ValidationIssue | FormValidationFailure | typeof SUPERSEDED | undefined> {
	if (isUnset(value) && !required) return undefined;
	try {
		const schema = (await bound?.settled(element, fieldPath)) ?? elementValueSchema(element);
		if (schema === undefined) return undefined;
		const ceiling = choiceListCeiling(schema);
		if (ceiling !== undefined && Array.isArray(value) && value.length > ceiling) {
			return Object.freeze({ type: VALUE_MISMATCH, severity: 'error' as const });
		}
		const result = await validateOnce(schema, value);
		if (result.issues === undefined) return undefined;
		const [first] = result.issues;
		const params = (first as { readonly params?: unknown } | undefined)?.params;
		return Object.freeze({
			type: VALUE_MISMATCH,
			...(isPlainObject(params) ? { params: frozenCopy(params) } : {}),
			severity: 'error' as const,
		});
	} catch (cause) {
		if (cause instanceof ValidationSuperseded) return SUPERSEDED;
		return new FormValidationFailure(fieldPath, { $type: VALUE_MISMATCH }, cause);
	}
}

type AuthoredRule = BaseValidationRule & { readonly id?: string; readonly severity?: ValidationSeverity };

/**
 * Validates one field value against each of its rules.
 *
 * @remarks
 * `issues` lists the rules the value fails in rule order, whatever order they finish in, one issue per
 * rule. A rule that cannot run is a failure rather than an issue, and the other rules still report: it
 * says nothing about the value.
 *
 * Once no rule reports an error, the element's value schema checks the value too ({@link checkValueSchema}), and its
 * issue comes after the rules' warnings. A value a rule refuses is not reported twice: `required` on an empty value,
 * or a derived bound the value schema also holds, is the one error.
 */
export async function validateFieldValue({
	element,
	value,
	values,
	fieldPath,
	registry,
	debounceScope,
	answerCache,
	inheritedRequired,
	requiredByConstraint,
	bound,
	signal,
}: ValidateFieldValueInput): Promise<FieldValidationResult> {
	const rules = effectiveRulesFor({
		element,
		values,
		fieldPath,
		registry,
		inheritedRequired,
		requiredByConstraint,
	}) as AuthoredRule[];
	let made: AbortSignal | undefined;
	const context = createValidationContext({
		values,
		fieldPath,
		debounceScope,
		answerCache,
		falseIsUnanswered: countsFalseAsUnanswered(element),
		signal: typeof signal === 'function' ? () => (made ??= signal()) : signal,
	});
	const overtaken = (): boolean => (typeof signal === 'function' ? made : signal)?.aborted === true;
	const required = isFieldRequired(rules);
	const results = await Promise.all(
		rules.map(async (rule): Promise<ValidationIssue | FormValidationFailure | typeof SUPERSEDED | undefined> => {
			try {
				const result = await z.safeParseAsync(
					createZodSchemaFromRules([rule], context, registry, { required }),
					value,
				);
				if (result.success) return undefined;
				const first = result.error.issues[0];
				const given = first?.code === 'custom' ? first.params : undefined;
				const reported = given?.[REPORTED_TEXT];
				const ruleParams = registry.getRuleParams(rule);
				const params = isPlainObject(given?.[REPORTED_PARAMS])
					? { ...ruleParams, ...given[REPORTED_PARAMS] }
					: ruleParams;
				const message = registry.getRuleMessage(rule, typeof reported === 'string' ? reported : undefined);
				return Object.freeze({
					type: rule.$type,
					...(rule.id === undefined ? {} : { ruleId: rule.id }),
					...(params === undefined ? {} : { params: frozenCopy(params) }),
					...(message ? { message } : {}),
					severity: rule.severity ?? 'error',
				});
			} catch (cause) {
				if (cause instanceof ValidationSuperseded || overtaken()) return SUPERSEDED;
				return new FormValidationFailure(fieldPath, rule, cause);
			}
		}),
	);
	const issues = results.filter(
		(found): found is ValidationIssue => found !== undefined && found !== SUPERSEDED && !(found instanceof Error),
	);
	const failures = results.filter((found): found is FormValidationFailure => found instanceof FormValidationFailure);
	const checked = issues.some(({ severity }) => severity === 'error')
		? undefined
		: await checkValueSchema(element, value, fieldPath, required, bound);
	if (checked instanceof FormValidationFailure) failures.push(checked);
	else if (checked && checked !== SUPERSEDED) issues.push(checked);
	return { issues, failures, superseded: checked === SUPERSEDED || results.includes(SUPERSEDED) };
}

/** Whether `path` is an excluded path or lies below one. */
export const isPathExcluded = (excluded: readonly string[], path: string): boolean =>
	excluded.some((around) => path === around || path.startsWith(`${around}.`));

/**
 * What the constraints and the authored `disabled` of one field say, in order, with the value of whatever was excluded before it absent.
 *
 * @remarks `required` is the field's own `require` constraint; the rules' own `required` is not in it. Ancestors are not folded in: see {@link foldFieldParticipation}.
 */
export interface FieldParticipation {
	readonly hidden: boolean;
	readonly disabled: boolean;
	readonly required: boolean;
}

/**
 * What takes part in a form, from its steps and the current values.
 *
 * @remarks
 * `excluded` lists the paths that take no part, each with everything below it. `skippedSteps` lists the ids of
 * the steps its constraints hide, which exclude every field they hold. `fields` has an entry for each rendered
 * path that has a constraint, is disabled by authoring or is held by a skipped step. An element without a name, such as a note
 * with a constraint, is keyed by its id under its parent's path.
 */
export interface Participation {
	readonly excluded: readonly string[];
	readonly skippedSteps: readonly string[];
	readonly fields: Readonly<Record<string, FieldParticipation>>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const NO_FIELD: FieldParticipation = Object.freeze({ hidden: false, disabled: false, required: false });

/**
 * The state of a path with its ancestors folded in: hidden or disabled when it or a path around it is, required when a `require` constraint of it or, for a field, of a container around it holds.
 *
 * @remarks A container's own `required` rule does not pass down; only its `require` constraint does.
 */
export function foldFieldParticipation(
	fields: Readonly<Record<string, FieldParticipation>>,
	path: string,
	{ inheritRequired = true }: { inheritRequired?: boolean } = {},
): FieldParticipation {
	const segments = path.split('.');
	let hidden = false;
	let disabled = false;
	let required = false;
	for (let depth = 1; depth <= segments.length; depth += 1) {
		const at = Object.hasOwn(fields, segments.slice(0, depth).join('.'))
			? fields[segments.slice(0, depth).join('.')]
			: undefined;
		if (!at) continue;
		hidden ||= at.hidden;
		disabled ||= at.disabled;
		if (depth === segments.length || inheritRequired) required ||= at.required;
	}
	return !hidden && !disabled && !required ? NO_FIELD : { hidden, disabled, required };
}

/**
 * Resolves which steps and paths take part, and what each constraint says, from the config and the current values.
 *
 * @remarks
 * One rule for every consumer of "does this field count", and the only place constraints are evaluated for a
 * form. A step a `show` or `hide` constraint hides is skipped and excludes everything it holds: its fields are hidden,
 * and disabled and required as they are when the step is resolved as shown, so what a renderer printed for them holds
 * until a value changes it. A field a
 * `show` or `hide` constraint hides, and a field that is disabled, whether authored (`disabled`) or by a
 * constraint (`disable`, `enable`), is excluded together with everything below it. Show, disable and require
 * are all read in one ordered pass, against the values with whatever was excluded before absent, so a field
 * cannot stay shown or required because of an answer nobody can give. A constraint that reads a field
 * resolved later sees its value as held. A field inside an excluded container still gets its own state, read against the values from before the container was excluded. An inactive wizard step is not excluded: it is only not rendered.
 *
 * `shownStep` resolves that step as if its constraints held, so its fields get their own states: a renderer that
 * authors every step's fields once, and lets the step's host hide a skipped step, reads those states for the markup
 * of that step only. The result is no verdict on what takes part: the steps after it read the held values of the
 * step, so only that step's fields are meaningful.
 */
export function resolveParticipation(
	steps: readonly ValidationStep[],
	values: Record<string, unknown>,
	{ shownStep }: { shownStep?: string } = {},
): Participation {
	let visible = values;
	const excluded: string[] = [];
	const skippedSteps: string[] = [];
	const fields: Record<string, FieldParticipation> = {};
	/** The values as they were when each excluded path was excluded, which what is inside it reads for its own display. */
	const visibleBefore = new Map<string, Record<string, unknown>>();
	const exclude = (path: string) => {
		excluded.push(path);
		const without = withoutValueAt(visible, path);
		if (isRecord(without)) visible = without;
	};
	for (const step of steps) {
		const skipped =
			Boolean(step.constraints?.length) &&
			step.id !== shownStep &&
			!evaluateConstraints({ constraints: step.constraints, values: visible }).shouldShow;
		const beforeStep = visible;
		const excludedBeforeStep = excluded.length;
		const paths = fieldElementPathsFor(step.elements, values, true);
		for (const { element, fieldPath } of paths) {
			const authored = element.disabled === true;
			const root = excluded.find((around) => isPathExcluded([around], fieldPath));
			if (root !== undefined) {
				const before = visibleBefore.get(root) ?? visible;
				const inside = element.constraints?.length
					? evaluateConstraints({ constraints: element.constraints, values: before, fieldPath })
					: undefined;
				if (authored || inside) {
					fields[fieldPath] = {
						hidden: inside ? !inside.shouldShow : false,
						disabled: authored || (inside?.shouldDisable ?? false),
						required: inside?.isRequired ?? false,
					};
				}
				continue;
			}
			if (!authored && !element.constraints?.length) continue;
			const { shouldShow, shouldDisable, isRequired } = evaluateConstraints({
				constraints: element.constraints,
				values: visible,
				fieldPath,
			});
			fields[fieldPath] = { hidden: !shouldShow, disabled: authored || shouldDisable, required: isRequired };
			if (!shouldShow || authored || shouldDisable) {
				visibleBefore.set(fieldPath, visible);
				exclude(fieldPath);
			}
		}
		if (!skipped) continue;
		if (step.id !== undefined) skippedSteps.push(step.id);
		visible = beforeStep;
		excluded.length = excludedBeforeStep;
		const hide = (path: string) => {
			fields[path] = { ...(fields[path] ?? NO_FIELD), hidden: true };
		};
		for (const element of step.elements) {
			const name = getElementName(element);
			if (!name) continue;
			hide(name);
			visibleBefore.set(name, visible);
			exclude(name);
		}
		for (const { fieldPath } of paths) hide(fieldPath);
	}
	return { excluded: [...new Set(excluded)], skippedSteps, fields };
}

/** Whether a config has anything that can exclude a path, so a container may skip resolving participation. */
export function hasParticipationRules(steps: readonly ValidationStep[]): boolean {
	return steps.some(
		(step) =>
			Boolean(step.constraints?.length) ||
			walkNamedElements(step.elements, '', true).some(
				({ element }) => element.disabled === true || Boolean(element.constraints?.length),
			),
	);
}

/** The fields a validation covers, and the values it was planned over. */
export interface ValidationPlan {
	readonly fields: readonly PlannedField[];
	readonly values: Record<string, unknown>;
}

/** One field to validate: its element, its rendered path, whether its own `require` constraint holds and whether one of a container around it does. */
export interface PlannedField extends FieldElementPath {
	readonly requiredByConstraint: boolean;
	readonly inheritedRequired: boolean;
}

/**
 * Lists the fields a validation of `names` covers: the requested paths that take part, expanded over live rows.
 *
 * @remarks
 * A field inside a container (fieldset or array) whose `require` constraint holds is required, at any
 * depth. The container's own `required` rule does not pass down. A planned path is one the validation
 * will report on, so a caller can say which paths are pending before it starts. `participation` is the
 * caller's own {@link resolveParticipation} of the same values, which the container keeps.
 */
export function planFormValidation({
	steps,
	values,
	names,
	exactNames = false,
	participation = resolveParticipation(steps, values),
}: Pick<ValidateFormValuesInput, 'steps' | 'values' | 'names' | 'exactNames'> & {
	participation?: Participation;
}): ValidationPlan {
	const { excluded, fields: states } = participation;
	const fields = steps
		.flatMap((step) => fieldElementPathsFor(step.elements, values))
		.filter(
			({ fieldPath }) => pathIsRequested(fieldPath, names, exactNames) && !isPathExcluded(excluded, fieldPath),
		)
		.map((field) => ({
			...field,
			requiredByConstraint: foldFieldParticipation(states, field.fieldPath, { inheritRequired: false }).required,
			inheritedRequired:
				!field.hasChildren &&
				foldFieldParticipation(states, field.fieldPath.split('.').slice(0, -1).join('.')).required,
		}));
	return { fields, values };
}

/** Runs a plan: every planned field against its value and rules, in parallel. */
export async function runValidationPlan(
	plan: ValidationPlan,
	{
		registry,
		debounceScope,
		answerCache = new Map(),
		bound,
		signalFor,
		signal,
	}: Pick<ValidateFormValuesInput, 'registry' | 'debounceScope'> & {
		/** The answers of the async rules; this run's own, shared by its fields, when omitted. */
		answerCache?: AsyncAnswerCache;
		/** Ends the whole run: once it aborts, no further batch of a list's rows is started. */
		signal?: CheckSignal;
		/** The derivations the form's elements bind props to, which the fields of an element that binds some are checked against. */
		bound?: Pick<BoundValueSchemas, 'settled'>;
		/** The signal that ends the check of the field at a path, when it has one: see {@link ValidateFieldValueInput.signal}. */
		signalFor?: (fieldPath: string) => CheckSignal | undefined;
	},
): Promise<FormValidationOutcome> {
	const lists = plannedLists(plan);
	const listPaths = new Set(lists.keys());
	const oversized = new Set(
		[...lists]
			.filter(([path, element]) => exceedsBound(plan.values, path, element, registry))
			.map(([path]) => path),
	);
	const planned = plan.fields
		.map((field) => ({ field, rows: enclosingRows(field.fieldPath, listPaths) }))
		.sort((left, right) => compareRows(left.rows, right.rows));
	const tallies = new Map<string, ListTally>();
	const tallyOf = (list: string): ListTally => {
		const found = tallies.get(list) ?? newTally();
		tallies.set(list, found);
		return found;
	};

	const issues: Record<string, readonly ValidationIssue[]> = {};
	const failures: Record<string, readonly FormValidationFailure[]> = {};
	const superseded: string[] = [];
	const skipped: string[] = [];
	const rowsFirst = planned.findIndex(({ rows }) => rows.length > 0);
	let end = (rowsFirst < 0 ? planned.length : rowsFirst) + ROW_BATCH;
	for (let at = 0; at < planned.length; at = end, end = at + ROW_BATCH) {
		if (at > 0 && (typeof signal === 'function' ? signal() : signal)?.aborted) break;
		const runnable = planned.slice(at, end).filter(({ field, rows }) => {
			if (rows.some(({ list }) => oversized.has(list))) {
				skipped.push(field.fieldPath);
				return false;
			}
			const full = rows.filter(({ list, index }) => tallyOf(list).isFull(index));
			for (const { list, index } of full) tallyOf(list).left.add(index);
			if (full.length > 0) skipped.push(field.fieldPath);
			return full.length === 0;
		});
		const results = await Promise.all(
			runnable.map(async ({ field: { element, fieldPath, inheritedRequired, requiredByConstraint }, rows }) => ({
				fieldPath,
				rows,
				result: await validateFieldValue({
					element,
					value: getValueAtPath(plan.values, fieldPath),
					values: plan.values,
					fieldPath,
					registry,
					debounceScope,
					answerCache,
					inheritedRequired,
					requiredByConstraint,
					bound,
					signal: signalFor?.(fieldPath),
				}),
			})),
		);
		for (const { fieldPath, rows, result } of results) {
			if (result.failures.length > 0) failures[fieldPath] = result.failures;
			if (result.superseded) superseded.push(fieldPath);
			if (result.issues.length === 0) continue;
			const blocking = result.issues.some((issue) => issue.severity === 'error');
			const refused = rows.filter(({ list, index }) => !tallyOf(list).admits(index, blocking));
			for (const { list, index } of refused) tallyOf(list)[blocking ? 'left' : 'leftWarned'].add(index);
			if (refused.length > 0) {
				if (blocking) skipped.push(fieldPath);
				continue;
			}
			for (const { list, index } of rows) tallyOf(list)[blocking ? 'errors' : 'warned'].add(index);
			issues[fieldPath] = result.issues;
		}
	}
	for (const [list, { left, leftWarned }] of tallies) {
		const rows = left.size > 0 ? left : leftWarned;
		if (rows.size === 0) continue;
		issues[list] = [
			...(issues[list] ?? []),
			{
				type: ROWS_NOT_REPORTED,
				params: { count: rows.size },
				severity: left.size > 0 ? 'error' : 'warning',
			},
		];
	}
	return { issues, failures, superseded, skipped };
}

/** The `type` of the issue at a list that has more failing rows than {@link MAX_LIST_ISSUES}; `params.count` is how many it leaves out. */
const ROWS_NOT_REPORTED = 'rowsNotReported';

/**
 * How many fields of the rows of lists a validation checks at once.
 *
 * @remarks A list's rows are checked in order, this many fields at a time, so a request whose rows all fail stops after the
 * first batches past {@link MAX_LIST_ISSUES} failing rows and does not check a million more. A form of fewer fields
 * checks them all at once, as it always did.
 */
const ROW_BATCH = 200;

/** The rows of each list that a validation has reported on, by their index in the list. */
interface ListTally {
	/** Rows that have an error issue reported. */
	readonly errors: Set<number>;
	/** Rows with only warnings reported. */
	readonly warned: Set<number>;
	/** Rows left out that have an error, or that were not checked after the list reported {@link MAX_LIST_ISSUES}. */
	readonly left: Set<number>;
	/** Rows left out that have only warnings. */
	readonly leftWarned: Set<number>;
	/** Whether the list has reported on as many rows with an error as it will, so a row it has not reported on is not checked. */
	isFull(index: number): boolean;
	/** Whether an issue of a row, blocking or not, is within what the list reports. */
	admits(index: number, blocking: boolean): boolean;
}

function newTally(): ListTally {
	const errors = new Set<number>();
	const warned = new Set<number>();
	return {
		errors,
		warned,
		left: new Set<number>(),
		leftWarned: new Set<number>(),
		isFull: (index) => errors.size >= MAX_LIST_ISSUES && !errors.has(index),
		admits: (index, blocking) =>
			blocking
				? errors.has(index) || errors.size < MAX_LIST_ISSUES
				: errors.has(index) || warned.has(index) || warned.size < MAX_LIST_ISSUES,
	};
}

/** The list containers a plan covers, by their rendered path. */
function plannedLists(plan: ValidationPlan): ReadonlyMap<string, ValidationElement> {
	return new Map(
		plan.fields.flatMap(({ element, fieldPath, hasChildren }) =>
			hasChildren && getElementContainerKind(element) === 'array' ? [[fieldPath, element] as const] : [],
		),
	);
}

/**
 * Whether the list at `listPath` holds more rows than it allows, so that no row is read.
 *
 * @remarks The bound is the one the submission schema holds the list to ({@link boundsOf}), and the list's own rules
 * still run, so the issue at the list says so once.
 */
function exceedsBound(
	values: Record<string, unknown>,
	listPath: string,
	element: ValidationElement,
	registry: ValidationRegistry,
): boolean {
	const rows = getValueAtPath<unknown>(values, listPath);
	const { maxItems } = boundsOf(element, registry);
	return Array.isArray(rows) && maxItems !== undefined && rows.length > maxItems;
}

/** A row of a list, by the list's rendered path and the row's index. */
interface ListRow {
	readonly list: string;
	readonly index: number;
}

/** The rows of `lists` that `fieldPath` is inside, outermost first: its own prefixes, as many as it is deep. */
function enclosingRows(fieldPath: string, lists: ReadonlySet<string>): readonly ListRow[] {
	const rows: ListRow[] = [];
	let prefix = '';
	for (const segment of fieldPath.split('.')) {
		if (lists.has(prefix) && /^\d+$/.test(segment)) rows.push({ list: prefix, index: Number(segment) });
		prefix = prefix === '' ? segment : `${prefix}.${segment}`;
	}
	return rows;
}

/** Orders fields row by row: a field outside any row first, then the fields of the first row of a list, and so on. */
function compareRows(left: readonly ListRow[], right: readonly ListRow[]): number {
	for (let depth = 0; depth < Math.min(left.length, right.length); depth += 1) {
		const difference = left[depth]!.index - right[depth]!.index;
		if (difference !== 0) return difference;
	}
	return left.length - right.length;
}

/**
 * Validates named fields and returns what each failed rule reported, by dotted path.
 *
 * @remarks
 * `names` limits validation to matching paths and their descendants, which lets callers validate a
 * wizard step without surfacing errors from later steps; `exactNames` limits it to the named paths
 * themselves. The results are flat so that a container and a row inside it can both fail: `contacts` and
 * `contacts.0.email` are separate keys. Paths that do not take part, see {@link resolveParticipation},
 * are not validated.
 */
export async function validateFormValues(input: ValidateFormValuesInput): Promise<FormValidationOutcome> {
	return runValidationPlan(planFormValidation(input), {
		...input,
		debounceScope: debounceApart(input.debounceScope),
	});
}
