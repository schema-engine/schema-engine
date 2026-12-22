import {
	collectStepFieldPaths,
	hasParticipationRules,
	isPathExcluded,
	planFormValidation,
	resolveParticipation,
	type Participation,
	runValidationPlan,
	type ValidationIssue,
} from '../engine/value-validation.js';
import type { AsyncAnswerCache } from '../schemas/validation/types.js';
import { createDebounceScope } from '../lib/debounce.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { loggableError, logger } from '../lib/logger.js';
import { frozenCopy } from '../lib/frozen-copy.js';
import { getValueAtPath } from '../lib/path-values.js';
import { isReservedPathKey } from '../lib/reserved-path-keys.js';
import {
	buildDependencyIndex,
	shouldSurfaceDependentError,
	type DependencyIndex,
} from '../schemas/validation/dependencies.js';
import { dirtyTree } from './dirty.js';
import { readHydration, readOwned } from './hydration.js';
import type { FieldArrayCommands } from './field-array.js';
import {
	anchorOf,
	flatIds,
	idsAt,
	replaceIdsAt,
	resolveAnchor,
	syncIds,
	type IdTree,
	type RowNode,
} from './row-ids.js';
import { refusedKeys, submittedTree, submittedValues, toFormPath, type SubmissionRecord } from './submission.js';
import { createRunTracker } from './stale-results.js';
import { buildSubmissionShape, type SubmissionShape } from '../lib/submission-shape.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import { FormPathError } from './path-error.js';
import {
	clearAround,
	clearAt,
	clearSelfAt,
	conformAt,
	coveredAt,
	entries,
	fromEntries,
	markAt,
	nodeAt,
	reorderAt,
	selfAt,
	setSelfAt,
	stable,
	type IsArrayAt,
	type Tree,
} from './state-tree.js';
import {
	FORM_ROOT,
	type BoundValueSchemas,
	type FormFieldEvent,
	type FormFieldSource,
	type FormStateContainer,
	type FormStateContainerOptions,
	type FormStateError,
	type FormStateErrorInput,
	type FormStateErrorsInput,
	type FormStateIssue,
	type FormStateSnapshot,
	type FormSubmitOptions,
	type FormSubmitResult,
	type FormValidateResult,
	type FormValueRefusal,
	type NativeValidity,
} from './types.js';
import {
	changedPaths,
	createMap,
	isStructural,
	isWithin,
	reconcile,
	reservedKeyPaths,
	setIn,
	stabilize,
	toInternal,
	toInternalRecord,
	toPlain,
	toPlainMap,
	type NullMap,
} from './value-tree.js';

/** The issues of one path in one source. */
type Issues = readonly FormStateIssue[];

/**
 * What the container's own validation recorded for one path.
 *
 * @remarks Nothing is stored for a path that has no errors or warnings.
 */
interface Finding {
	readonly errors: Issues;
	readonly warnings: Issues;
}

/** What a rule of a path read when a server error was applied, so an edit of it clears the error. */
interface Dependency {
	readonly reference: string;
	readonly value: unknown;
}

/** A server error: its issues, and the values its path's rules read when it was applied. */
interface ServerEntry {
	readonly issues: Issues;
	readonly dependencies: readonly Dependency[];
}

/** A native fact and the value it describes; it is dropped once the value at its path is another. */
interface NativeFact {
	readonly validity: NativeValidity;
	readonly value: unknown;
}

/**
 * Everything the container holds. Replaced as a whole by every command; no part is mutated.
 *
 * @remarks
 * Field state is held in the shape of the values (see `state-tree.ts`), so a row's state is the row's
 * element of each array and moves with it. `validation` is what the container's own checks recorded,
 * `server` what a host set, `native` what the controls reported with their input. `failed` marks the
 * paths whose check failed and `validated` those a recorded check decided, `''` for the whole form.
 * `validating` marks the paths a check is running for. `excluded` lists the paths that take no part.
 */
interface State {
	readonly values: NullMap;
	readonly defaults: NullMap;
	readonly validation: Tree<Finding>;
	readonly server: Tree<ServerEntry>;
	readonly native: Tree<NativeFact>;
	readonly touched: Tree<true>;
	readonly failed: Tree<true>;
	readonly validated: Tree<true>;
	readonly validating: Tree<true>;
	readonly dirty: Tree<true>;
	readonly ids: IdTree | undefined;
	readonly excluded: readonly string[];
	/** What the constraints say, in order, as {@link resolveParticipation} resolved it; the same object while it is unchanged. */
	readonly participation: Participation;
	readonly exclusionVersion: number;
	/** Resets so far. */
	readonly generation: number;
	/** The paths of the fields a write from outside has taken over from their bound defaults. */
	readonly owned: readonly string[] | undefined;
}

/** A row while an operation rebuilds an array: where it was, and what it is now. */
interface RowEntry {
	readonly from?: number;
	readonly value: unknown;
	readonly node: RowNode;
}

/** What a rule check found for one path. */
interface PathFindings {
	readonly errors: FormStateIssue[];
	readonly warnings: FormStateIssue[];
}

const NO_ISSUES: Issues = Object.freeze([]);
const NO_PAYLOAD: Readonly<Record<string, unknown>> = Object.freeze({});
const readAt = (root: NullMap, path: string): unknown => getValueAtPath(root, path);
const isRow = (index: number, length: number): boolean => Number.isInteger(index) && index >= 0 && index < length;
const asRows = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);
const arrayIn =
	(values: NullMap): IsArrayAt =>
	(path) =>
		Array.isArray(readAt(values, path));

interface IssueParts {
	readonly ruleId?: string;
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
}

const issue = (type: string, source: FormStateIssue['source'], parts: IssueParts = {}): FormStateIssue =>
	Object.freeze({
		type,
		source,
		...(parts.ruleId === undefined ? {} : { ruleId: parts.ruleId }),
		...(parts.params === undefined ? {} : { params: parts.params }),
		...(parts.message === undefined ? {} : { message: parts.message }),
	});

const ruleIssue = (found: ValidationIssue): FormStateIssue =>
	issue(found.type, 'validation', { ruleId: found.ruleId, params: found.params, message: found.message });

const nativeIssue = (validity: NativeValidity): FormStateIssue =>
	issue(validity.type, 'native', { params: validity.params, message: validity.message });

const sameParams = (a: unknown, b: unknown): boolean => Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

const sameIssue = (a: FormStateIssue, b: FormStateIssue): boolean =>
	a.type === b.type &&
	a.source === b.source &&
	a.ruleId === b.ruleId &&
	a.message === b.message &&
	sameParams(a.params, b.params);

const sameIssues = (a: Issues, b: Issues): boolean =>
	a.length === b.length && a.every((known, index) => sameIssue(known, b[index]));

/** The previous issues when `next` says the same, so an unchanged path keeps its objects. */
const reuseIssues = (previous: Issues | undefined, next: Issues): Issues =>
	previous && sameIssues(previous, next) ? previous : Object.freeze([...next]);

/** The previous finding when `next` reports the same, `undefined` when it reports nothing. */
function reuseFinding(previous: Finding | undefined, errors: Issues, warnings: Issues): Finding | undefined {
	if (errors.length === 0 && warnings.length === 0) return undefined;
	if (previous && sameIssues(previous.errors, errors) && sameIssues(previous.warnings, warnings)) return previous;
	return Object.freeze({
		errors: errors.length === 0 ? NO_ISSUES : Object.freeze([...errors]),
		warnings: warnings.length === 0 ? NO_ISSUES : Object.freeze([...warnings]),
	});
}

/** The error a list of issues makes, reusing `previous` when nothing in it changed. */
function errorOf(issues: Issues, previous: FormStateError | undefined): FormStateError {
	if (previous && sameIssues(previous.all, issues)) return previous;
	return Object.freeze({ ...issues[0], all: Object.freeze([...issues]) });
}

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
	a.length === b.length && a.every((value, index) => value === b[index]);

const internalPath = (path: string): string => (path === FORM_ROOT ? '' : path);
const publicPath = (path: string): string => (path === '' ? FORM_ROOT : path);

const hasMarkAround = (tree: Tree<true>, path: string): boolean =>
	coveredAt(tree, path) || nodeAt(tree, path) !== undefined;

/**
 * The row a path names that its array does not have, if any.
 *
 * @remarks An index segment below a value that is not an array or an object (absent, or a primitive) names a row of an array with no rows; a name below an absent object does not.
 */
function missingRow(
	path: string,
	values: NullMap,
): { readonly segment: string; readonly above: string; readonly length: number } | undefined {
	const segments = internalPath(path).split('.').filter(Boolean);
	for (const [depth, segment] of segments.entries()) {
		const above = segments.slice(0, depth).join('.');
		const value = depth === 0 ? values : readAt(values, above);
		const isIndex =
			String(Number(segment)) === segment && Number.isInteger(Number(segment)) && Number(segment) >= 0;
		if (Array.isArray(value) && !(isIndex && Number(segment) < value.length)) {
			return { segment, above, length: value.length };
		}
		if (/^\d+$/.test(segment) && !Array.isArray(value) && !isStructural(value)) {
			return { segment, above, length: 0 };
		}
	}
	return undefined;
}

/** Where the row `path` is in went when an operation on `array` put its rows in `order`, or none when the operation removed it. */
function movedPath(path: string, array: string, order: ReadonlyArray<number | undefined>): string | undefined {
	if (!path.startsWith(`${array}.`)) return path;
	const [row = '', ...rest] = path.slice(array.length + 1).split('.');
	const moved = order.indexOf(Number(row));
	return moved === -1 ? undefined : [array, moved, ...rest].join('.');
}

/** The marks that belong to paths taking part. */
function withoutExcluded(flat: NullMap<true>, excluded: readonly string[]): NullMap<true> {
	if (excluded.length === 0) return flat;
	const kept = createMap<true>();
	for (const path of Object.keys(flat)) if (!isPathExcluded(excluded, path)) kept[path] = true;
	return stabilize(flat, kept);
}

/** The errors of each path in `found`, reusing the objects of `previous` while their issues are unchanged. */
function shapeErrors(
	found: NullMap<FormStateIssue[]>,
	previous: NullMap<FormStateError> | undefined,
): NullMap<FormStateError> {
	const merged = createMap<FormStateError>();
	for (const [path, issues] of Object.entries(found)) merged[path] = errorOf(issues, previous?.[path]);
	return stabilize(previous ?? createMap<FormStateError>(), merged);
}

/** The fact for `validity` and the value it describes, `previous` when it says the same. */
function factOf(previous: NativeFact | undefined, validity: NativeValidity, value: unknown): NativeFact {
	if (
		previous &&
		Object.is(previous.value, value) &&
		previous.validity.type === validity.type &&
		previous.validity.message === validity.message &&
		sameParams(previous.validity.params, validity.params)
	) {
		return previous;
	}
	return Object.freeze({
		validity: Object.freeze({
			type: validity.type,
			...(validity.params === undefined ? {} : { params: frozenCopy(validity.params) }),
			...(validity.message === undefined ? {} : { message: validity.message }),
		}),
		value,
	});
}

/** The native facts with the ones that describe a value that is gone removed. */
function pruneNative(tree: Tree<NativeFact>, values: NullMap): Tree<NativeFact> {
	return stable(
		tree,
		entries(tree).reduce(
			(kept, [path, fact]) => (Object.is(readAt(values, path), fact.value) ? kept : clearSelfAt(kept, path)),
			tree,
		),
	);
}

/** What a path's rules read, as the values they have now. */
function dependenciesOf(path: string, values: NullMap, index: DependencyIndex): readonly Dependency[] {
	return index
		.referencesOf(path)
		.map((reference) => ({ reference, value: readAt(values, resolveFieldRef(reference, path)) }));
}

/** The issues a host gave for one path, as the container keeps them. */
function serverIssues(input: FormStateErrorInput | readonly FormStateErrorInput[]): Issues {
	return (Array.isArray(input) ? (input as readonly FormStateErrorInput[]) : [input as FormStateErrorInput]).map(
		(given) =>
			issue(given.type ?? 'server', 'server', {
				params: given.params === undefined ? undefined : frozenCopy(given.params),
				message: given.message,
			}),
	);
}

/**
 * Rejects a path whose segment the engine reserves, as no field can be named that.
 *
 * @throws {FormPathError} With the reason `'reserved-segment'`.
 */
function assertFieldPath(path: string, command: string): void {
	const reserved = path.split('.').find(isReservedPathKey);
	if (reserved !== undefined) {
		throw new FormPathError(
			path,
			'reserved-segment',
			`${command}: '${path}' has the reserved segment '${reserved}'; a segment cannot start with '__' or be constructor, prototype or __proto__.`,
		);
	}
}

/**
 * The keys of a whole tree that a write drops, each with a reserved segment.
 *
 * @throws {TypeError} When `values` is not a plain record, before anything is written.
 */
function refusedOnWrite(command: string, values: unknown): FormValueRefusal[] {
	if (!isPlainObject(values)) throw new TypeError(`${command}: the values must be a plain record.`);
	return reservedKeyPaths(values).map((path) => ({ path, reason: 'reserved-segment' }));
}

/** Rejects a path that names a row its array does not have; a path below an absent object is allowed. */
function assertRowsExist(path: string, values: NullMap): void {
	const missing = missingRow(path, values);
	if (missing) {
		throw new FormPathError(
			path,
			'missing-row',
			`setServerErrors: '${path}' names row '${missing.segment}' of '${missing.above}', which has ${missing.length} rows.`,
		);
	}
}

/** The facts with `reported` recorded for `path`: `null` withdraws, a fact is kept with the value it describes. */
function withFact(
	tree: Tree<NativeFact>,
	path: string,
	reported: NativeValidity | null,
	values: NullMap,
): Tree<NativeFact> {
	if (reported === null) return stable(tree, clearSelfAt(tree, path));
	const known = selfAt(tree, path);
	const fact = factOf(known, reported, readAt(values, path));
	return fact === known ? tree : setSelfAt(tree, path, fact, arrayIn(values));
}

/** What a host set no longer describes the value at `path`, or the paths around it, once it changed. */
function dropHostErrors(server: Tree<ServerEntry>, path: string, includeBelow: boolean): Tree<ServerEntry> {
	const around = clearAround(server, path);
	return includeBelow ? clearAt(around, path) : clearSelfAt(around, path);
}

/** A path a change wrote, `exact` when it gave a list new rows: its own rules are checked and the rows are left alone. */
interface ChangedPath {
	readonly path: string;
	readonly exact?: boolean;
}

/** `work`, or `undefined` as soon as `signal` aborts, whatever `work` answers or throws afterwards. */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T | undefined> {
	if (!signal) return work;
	return new Promise((resolve, reject) => {
		const abort = (): void => resolve(undefined);
		signal.addEventListener('abort', abort);
		if (signal.aborted) abort();
		work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
	});
}

/** What keeps the bound defaults of a form, which the derivations of its runtime give a container with {@link ContainerInternals.bind}. */
export interface ContainerDefaultHooks {
	/** Called after each commit that changed the values, the defaults, what takes part or whose a field is. */
	follow(): void;
	/**
	 * Called by a reset, before it commits, with the values and the fields to keep as the user's it was given; answers the
	 * `owned` the reset commits.
	 */
	reset(
		values: Readonly<Record<string, unknown>> | undefined,
		owned: readonly string[] | undefined,
	): readonly string[] | undefined;
	/**
	 * What an explicit check of `names` waits for before it reads the values, or `undefined` to read them at once. The wait
	 * is given up when `signal` aborts.
	 */
	settle(names: readonly string[] | undefined, exact: boolean, signal?: AbortSignal): Promise<unknown> | undefined;
	/**
	 * The fields taken over once a write from outside the form, told before it is committed, is in. A field `said` names
	 * is taken over or not as it says.
	 */
	written(
		previousValues: NullMap,
		values: NullMap,
		said?: ReadonlyMap<string, boolean>,
	): readonly string[] | undefined;
}

/** What the runtime reads and writes of a container it made with {@link createRuntimeContainer}, besides its public commands. */
export interface ContainerInternals {
	/** Checks `paths` again, which the runtime asks when their bound options change. */
	recheck(paths: readonly string[]): Promise<unknown>;
	/** Aborts the signal of every check in flight, which the runtime asks when it unmounts; checks that start later are not aborted. */
	abortChecks(): void;
	/** Runs `hooks`, at once and as long as the container lives, and takes what they write as the server snapshot. */
	bind(hooks: ContainerDefaultHooks): void;
	state(): {
		readonly values: NullMap;
		readonly defaults: NullMap;
		readonly dirty: Tree<true>;
		readonly owned: readonly string[] | undefined;
	};
	/** Writes a value and replaces the defaults in one commit, with no validation; `undefined` when the value was already there. */
	write(path: string, value: unknown, defaults: NullMap): NullMap | undefined;
	/** What follows a write of the form's own: the open visit starts over, and what was checked is checked again. */
	moved(path: string, previousValues: NullMap): void;
	commit(change: { readonly defaults?: NullMap; readonly owned?: readonly string[] | undefined }): void;
	batch<T>(work: () => T): T;
}

/**
 * Creates the engine's reference {@link FormStateContainer}: framework-free, with the engine's validation.
 *
 * @remarks
 * Values live in null-prototype maps and come out of the snapshot as frozen plain records; both views
 * share structure, so a branch no command touched keeps its reference. Validation goes through
 * `planFormValidation` and `runValidationPlan` with one debounce scope for recorded validation. Each silent
 * {@link FormStateContainer.checkValidity} gets a scope of its own, so it neither replaces a debounced call of
 * the validation that writes errors nor another check's, and answers for the value it was called with.
 *
 * Errors, native facts, touched marks and checks are trees with a slot per node, in the shape of the
 * values. A row operation is one splice, applied to the values and to every tree in the same commit, so
 * state cannot fall out of step with its rows. A validation result that arrives late finds its fields by
 * row id, not by index, and is applied only while the scope it covered is current.
 */
export function createFormStateContainer(options: FormStateContainerOptions): FormStateContainer {
	return createRuntimeContainer(options).container;
}

/** The reason a runtime gives when it aborts the checks of a container as it unmounts, so they end at once and are not run again. */
const UNMOUNTED = 'unmounted';

/** The container of a runtime, whose checks give up what they wait for when the signal of the command that asked aborts. */
export interface RuntimeContainer extends FormStateContainer {
	write: NonNullable<FormStateContainer['write']>;
	validate(paths?: readonly string[], signal?: AbortSignal): Promise<FormValidateResult>;
	submit(options?: FormSubmitOptions, signal?: AbortSignal): Promise<FormSubmitResult>;
}

/** What a runtime builds its container from: the public options and the `owned` list of a stored record. */
export interface RuntimeContainerOptions extends FormStateContainerOptions {
	/**
	 * The fields with a bound default that start as the user's, as the `owned` of a snapshot lists them.
	 *
	 * @remarks Not an option of {@link createFormStateContainer}, which has no bound defaults to filter it by: the runtime
	 * checks it and passes it only when its form has them. A snapshot with its own `owned` wins.
	 */
	readonly owned?: readonly string[];
}

/**
 * {@link createFormStateContainer}, with what the runtime that makes the container reads and writes of it.
 *
 * @param bound - The derivations the form's elements bind props to, so a field whose options come from one is checked
 * against the list it holds. Without it an element reads its bound keys as `undefined`, which is what the form's
 * submission schema does.
 */
export function createRuntimeContainer(
	options: RuntimeContainerOptions,
	bound?: BoundValueSchemas,
): {
	readonly container: RuntimeContainer;
	readonly internals: ContainerInternals;
} {
	const { config, registry } = options;
	const { validationMode, reValidateMode } = config;
	const elements = config.steps.flatMap((step) => step.elements);
	const tracker = createRunTracker();
	const debounceScope = createDebounceScope();
	/** Replaced by a reset, not emptied: a check still in flight then writes into the one it started with. */
	let answerCache: AsyncAnswerCache = new Map();
	/** The signal of the recorded checks in flight: a reset or an unmount aborts it, and the checks that start after get a new one. */
	let checks = new AbortController();
	/** The same for a check that records nothing, which a reset leaves alone: only an unmount aborts it. */
	let silentChecks = new AbortController();
	/** What ends the latest recorded check of each field, so that a newer check of it overtakes the older one. */
	const fieldChecks = new Map<string, AbortController>();
	function abortChecks(reason?: typeof UNMOUNTED): void {
		const ending = checks;
		checks = new AbortController();
		fieldChecks.clear();
		ending.abort(reason);
		if (reason === UNMOUNTED) {
			const silent = silentChecks;
			silentChecks = new AbortController();
			silent.abort(reason);
		}
	}
	const listeners = new Set<() => void>();
	const fieldListeners = new Set<(event: FormFieldEvent) => void>();
	const participates = hasParticipationRules(config.steps);
	let rowCounter = 0;
	const adoptedIds = new Set<string>();
	const mintId = (): string => {
		let id = `row-${++rowCounter}`;
		while (adoptedIds.has(id)) id = `row-${++rowCounter}`;
		return id;
	};

	const NO_PARTICIPATION: Participation = Object.freeze({
		excluded: Object.freeze([]),
		skippedSteps: Object.freeze([]),
		fields: Object.freeze({}),
	});

	/** The participation of `values`, keeping the previous object's parts that are equal so a snapshot's reference holds while nothing changed. */
	function participationOf(values: NullMap, previous: Participation = NO_PARTICIPATION): Participation {
		if (!participates) return NO_PARTICIPATION;
		const next = resolveParticipation(config.steps, toPlain(values) as Record<string, unknown>);
		const excluded = sameList(next.excluded, previous.excluded) ? previous.excluded : Object.freeze(next.excluded);
		const skippedSteps = sameList(next.skippedSteps, previous.skippedSteps)
			? previous.skippedSteps
			: Object.freeze(next.skippedSteps);
		const names = Object.keys(next.fields);
		const same =
			names.length === Object.keys(previous.fields).length &&
			names.every((name) => {
				const before = Object.hasOwn(previous.fields, name) ? previous.fields[name] : undefined;
				const now = next.fields[name];
				return (
					before?.hidden === now.hidden &&
					before.disabled === now.disabled &&
					before.required === now.required
				);
			});
		const fields = same
			? previous.fields
			: Object.freeze(
					Object.fromEntries(Object.entries(next.fields).map(([name, one]) => [name, Object.freeze(one)])),
				);
		return excluded === previous.excluded && skippedSteps === previous.skippedSteps && fields === previous.fields
			? previous
			: Object.freeze({ excluded, skippedSteps, fields });
	}

	const submissionShape = buildSubmissionShape(config.steps);
	const hydrated = options.snapshot === undefined ? undefined : readHydration(options.snapshot);
	for (const id of hydrated?.taken ?? []) adoptedIds.add(id);
	const initialDefaults = toInternalRecord(options.defaults ?? {});
	const initialValues = hydrated?.values ?? initialDefaults;
	const initialParticipation = participationOf(initialValues);
	let state: State = {
		values: initialValues,
		defaults: initialDefaults,
		validation: undefined,
		server: undefined,
		native: undefined,
		touched: undefined,
		failed: undefined,
		validated: undefined,
		validating: undefined,
		dirty: hydrated ? dirtyTree(initialValues, initialDefaults) : undefined,
		ids: hydrated ? hydrated.ids : syncIds(undefined, initialValues, mintId),
		participation: initialParticipation,
		excluded: initialParticipation.excluded,
		exclusionVersion: 0,
		generation: 0,
		owned: hydrated?.owned ?? options.owned,
	};

	const declaredFor = new WeakMap<NullMap, ReadonlySet<string>>();

	/**
	 * The paths some field of the config expands to for `values`, with every path above them.
	 *
	 * @remarks The rows are the live ones, so a path below a row that is gone is not declared, and neither is a name no field has.
	 */
	function declaredPaths(values: NullMap): ReadonlySet<string> {
		const known = declaredFor.get(values);
		if (known) return known;
		const declared = new Set<string>();
		for (const path of collectStepFieldPaths({ elements }, toPlain(values) as Record<string, unknown>)) {
			const segments = path.split('.');
			for (let depth = 1; depth <= segments.length; depth += 1) declared.add(segments.slice(0, depth).join('.'));
		}
		declaredFor.set(values, declared);
		return declared;
	}

	/** Whether the value at a path is an array, which decides how its field state is shaped. */
	const isArrayNow: IsArrayAt = (path) => Array.isArray(readAt(state.values, path));

	interface Derived {
		readonly validation: Tree<Finding>;
		readonly server: Tree<ServerEntry>;
		readonly excluded: readonly string[];
		readonly errors: NullMap<FormStateError>;
		readonly warnings: NullMap<FormStateError>;
	}
	let derivedFor: Derived | undefined;

	/**
	 * The error and the warning of each path.
	 *
	 * @remarks
	 * An error lists what the server said, then what the container's validation recorded (the rules in
	 * authored order, then the native fact), the first shown. A path that takes no part has none of them.
	 * Server errors are left out here, not deleted, so a path that takes part again finds them as they were;
	 * `commit` clears what the checks recorded for a path the moment it is excluded, since a path that
	 * returns is re-validated and its old findings described a value it may no longer have.
	 */
	function derive(current: State): Derived {
		if (
			derivedFor &&
			derivedFor.validation === current.validation &&
			derivedFor.server === current.server &&
			derivedFor.excluded === current.excluded
		) {
			return derivedFor;
		}
		const takesPart = ([path]: readonly [string, unknown]) => !isPathExcluded(current.excluded, path);
		const errors = createMap<FormStateIssue[]>();
		for (const [path, entry] of entries(current.server).filter(takesPart)) {
			(errors[publicPath(path)] ??= []).push(...entry.issues);
		}
		const warnings = createMap<FormStateIssue[]>();
		const before = derivedFor;
		for (const [path, finding] of entries(current.validation).filter(takesPart)) {
			const where = publicPath(path);
			if (finding.errors.length > 0) (errors[where] ??= []).push(...finding.errors);
			if (finding.warnings.length > 0) warnings[where] = [...finding.warnings];
		}
		derivedFor = {
			validation: current.validation,
			server: current.server,
			excluded: current.excluded,
			errors: shapeErrors(errors, before?.errors),
			warnings: shapeErrors(warnings, before?.warnings),
		};
		return derivedFor;
	}

	const marksFor = new Map<string, { tree: Tree<true>; excluded: readonly string[]; flat: NullMap<true> }>();
	function marks(kind: string, tree: Tree<true>, excluded: readonly string[] = []): NullMap<true> {
		const known = marksFor.get(kind);
		if (known && known.tree === tree && known.excluded === excluded) return known.flat;
		const merged = createMap<true>();
		for (const [path] of entries(tree)) merged[publicPath(path)] = true;
		const flat = stabilize(known?.flat ?? createMap<true>(), withoutExcluded(merged, excluded));
		marksFor.set(kind, { tree, excluded, flat });
		return flat;
	}

	let flatIdsFor: { ids: IdTree | undefined; flat: NullMap<readonly string[]> } | undefined;
	function flatRowIds(current: State): NullMap<readonly string[]> {
		if (flatIdsFor && flatIdsFor.ids === current.ids) return flatIdsFor.flat;
		const flat = stabilize(flatIdsFor?.flat ?? createMap<readonly string[]>(), flatIds(current.ids));
		flatIdsFor = { ids: current.ids, flat };
		return flat;
	}

	let publicFor: { readonly from: Participation; readonly view: FormStateSnapshot['participation'] } | undefined;
	function publicParticipation(from: Participation): FormStateSnapshot['participation'] {
		if (publicFor?.from === from) return publicFor.view;
		const view = Object.freeze({ skippedSteps: from.skippedSteps, fields: from.fields });
		const reused =
			publicFor && publicFor.view.skippedSteps === view.skippedSteps && publicFor.view.fields === view.fields
				? publicFor.view
				: view;
		publicFor = { from, view: reused };
		return reused;
	}

	function toSnapshot(current: State): FormStateSnapshot {
		const derived = derive(current);
		return Object.freeze({
			values: toPlain(current.values) as FormStateSnapshot['values'],
			errors: toPlainMap(derived.errors),
			warnings: toPlainMap(derived.warnings),
			touched: toPlainMap(marks('touched', current.touched)),
			dirty: toPlainMap(marks('dirty', current.dirty)),
			rowIds: toPlainMap(flatRowIds(current)),
			validating: toPlainMap(marks('validating', current.validating, current.excluded)),
			isValid: Object.keys(derived.errors).length === 0,
			generation: current.generation,
			participation: publicParticipation(current.participation),
			...(current.owned && { owned: current.owned }),
		});
	}

	let snapshot = toSnapshot(state);
	let serverSnapshot = snapshot;

	let batchDepth = 0;
	let notifyAfterBatch = false;
	let defaultHooks: ContainerDefaultHooks | undefined;

	function notify(): void {
		dispatch(() => {
			for (const listener of listeners) listener();
		});
	}

	/**
	 * Runs one command's synchronous work, so every commit in it reaches subscribers as one notification.
	 *
	 * @remarks
	 * A command that starts a validation commits the pending marks before the validation's first await; the
	 * batch folds that into the command's own update.
	 */
	function batch<T>(work: () => T): T {
		batchDepth += 1;
		try {
			return work();
		} finally {
			batchDepth -= 1;
			if (batchDepth === 0 && notifyAfterBatch) {
				notifyAfterBatch = false;
				notify();
			}
		}
	}

	/** The server errors whose path's rules read a value other than the one they were applied against. */
	function pruneServer(current: State): Tree<ServerEntry> {
		return stable(
			current.server,
			entries(current.server).reduce(
				(kept, [path, entry]) =>
					entry.dependencies.every(({ reference, value }) =>
						Object.is(readAt(current.values, resolveFieldRef(reference, path)), value),
					)
						? kept
						: clearSelfAt(kept, path),
				current.server,
			),
		);
	}

	/**
	 * Applies one update atomically and notifies, only when something observable changed.
	 *
	 * @remarks With bound defaults, what an update makes of them is part of the same notification.
	 */
	function commit(change: Partial<State>): void {
		const hooks = defaultHooks;
		if (!hooks) return apply(change);
		batch(() => {
			const { values, defaults, participation, generation, owned } = state;
			apply(change);
			if (
				state.values !== values ||
				state.defaults !== defaults ||
				state.participation !== participation ||
				state.generation !== generation ||
				state.owned !== owned
			) {
				hooks.follow();
			}
		});
	}

	function apply(change: Partial<State>): void {
		const previous = state;
		let next: State = { ...previous, ...change };
		let reeligible: string[] = [];
		if (next.values !== previous.values || next.defaults !== previous.defaults) {
			next = { ...next, dirty: stable(previous.dirty, dirtyTree(next.values, next.defaults)) };
		}
		if (next.values !== previous.values) {
			if (next.native) next = { ...next, native: pruneNative(next.native, next.values) };
			if (next.server) next = { ...next, server: pruneServer(next) };
			if (participates) {
				const participation = participationOf(next.values, previous.participation);
				const { excluded } = participation;
				next = { ...next, participation };
				if (excluded !== previous.excluded) {
					const dropped = excluded.filter((path) => !isPathExcluded(previous.excluded, path));
					reeligible = previous.excluded.filter(
						(path) =>
							!isPathExcluded(excluded, path) &&
							(hasMarkAround(next.failed, path) || hasMarkAround(next.validated, path)),
					);
					next = {
						...next,
						excluded,
						exclusionVersion: previous.exclusionVersion + 1,
						validation: dropped.reduce((tree, path) => clearAt(tree, path), next.validation),
						validating: dropped.reduce((tree, path) => clearAt(tree, path), next.validating),
					};
				}
			}
		}
		state = next;
		const nextSnapshot = toSnapshot(next);
		const changed =
			nextSnapshot.owned !== snapshot.owned ||
			(Object.keys(nextSnapshot) as Array<keyof FormStateSnapshot>).some(
				(key) => nextSnapshot[key] !== snapshot[key],
			);
		if (changed) {
			snapshot = nextSnapshot;
			if (batchDepth > 0) notifyAfterBatch = true;
			else notify();
		}
		if (reeligible.length > 0) validateQuietly(reeligible, { record: true, markFailed: false });
	}

	const isFailed = (path: string): boolean => coveredAt(state.failed, path);
	const isTouched = (path: string): boolean => coveredAt(state.touched, path);

	function validatesOn(event: 'change' | 'blur', path: string): boolean {
		const target = event === 'change' ? 'onChange' : 'onBlur';
		if (isFailed(path)) return reValidateMode === target;
		if (validationMode === 'onTouched') return event === 'blur' || isTouched(path);
		return validationMode === 'all' || validationMode === target;
	}

	type Outcome = FormValidateResult['outcome'];

	interface ValidationMode {
		/** Writes the result, tracks it against later requests and marks its paths pending; a silent check does none of that. */
		readonly record: boolean;
		/** Starts re-validation by `reValidateMode` for the paths when they fail. */
		readonly markFailed: boolean;
		/** Match `names` as exact paths, not as prefixes. */
		readonly exact?: boolean;
		/** Run once more over the same rows when the result was overtaken; a second overtaking is `'overtaken'`. */
		readonly retry?: boolean;
		/** Gives up what the check waits for when it aborts. */
		readonly signal?: AbortSignal;
		/** Reject, rather than only record, when a rule could not run. */
		readonly reject?: boolean;
		/** The submission this check validates: it keeps the values of the run that decided it, passed or invalid, so a strict submission refuses the keys of the values it validated. */
		readonly submission?: SubmissionRecord;
		/** Waits for the derivations that write a checked field before it reads the values. */
		readonly settle?: boolean;
	}

	/** Runs a check nobody awaits: an automatic one, which logs a rule that could not run and never rejects for it. */
	function validateQuietly(names: readonly string[], mode: ValidationMode): void {
		runValidation(names, mode).catch((error: unknown) => {
			logger.error('A validation the form state container started on its own failed.', {
				error: loggableError(error),
			});
		});
	}

	/**
	 * Validates `names` (the whole form when omitted; nothing when empty) against the values as they are now.
	 *
	 * @remarks
	 * The check records its scope when it starts: the values and native facts it reads, the values its
	 * rules depend on, the rows by id, the exclusions and the reset generation. A silent check answers for
	 * that scope as it was, and for the server errors then too. A recorded result is applied path by path,
	 * at the place its fields have now: each path is found again through the ids of the rows it ran through,
	 * so a result for a row that moved lands on that row, and one for a row that is gone is dropped. It is
	 * dropped for a path when that path's value or native fact changed while it ran, a value a rule of the
	 * path reads changed, or a check that started later asked for the path. A reset drops the whole result,
	 * nothing is run again, and the call is `'overtaken'`. When the scope was overtaken otherwise, an
	 * explicit check runs once more over the same rows, wherever they are by then, and is `'overtaken'` when
	 * that one is overtaken too or a row it was asked about is gone. A silent check is never overtaken by a reset: it
	 * answers for the state it started from.
	 *
	 * A check that waits for derived defaults waits until no derivation it needs is running, since what it waited for may
	 * have been asked again by the time it resumes, and is `'overtaken'` when a reset came or `mode.signal` aborted
	 * meanwhile. A check whose signal aborts ends at once: it releases its `validating` marks, records nothing, whatever its
	 * rules answer afterwards, and is not run again.
	 *
	 * The rules of a field are given a signal that aborts when the check is overtaken (a recorded check of the same field
	 * started later), when the form is reset (not for a silent check), when the runtime unmounts and when `mode.signal` aborts, so a request a
	 * rule made through its `fetch` ends with it. An unmount ends the check like an abort of `mode.signal`; a reset leaves a recorded check to the tracker, which drops the result.
	 */
	async function runValidation(names: readonly string[] | undefined, mode: ValidationMode): Promise<Outcome> {
		if (names?.length === 0) return 'passed';
		const root = mode.record ? checks.signal : silentChecks.signal;
		if (mode.settle) {
			const { generation } = state;
			const waiting = () => defaultHooks?.settle(names, mode.exact === true, mode.signal);
			for (let settling = waiting(); settling; settling = waiting()) {
				const settled = await settling.then(
					() => true,
					() => false,
				);
				if (!settled || state.generation !== generation) return 'overtaken';
			}
			if (root.reason === UNMOUNTED) return 'overtaken';
		}
		const start = {
			values: state.values,
			ids: state.ids,
			validation: state.validation,
			native: state.native,
			server: state.server,
			excluded: state.excluded,
			participation: state.participation,
			exclusionVersion: state.exclusionVersion,
		};
		const startIndex = mode.record ? dependencyIndex() : undefined;
		const used = new Map<string, { readonly element: object; readonly schema: unknown }>();
		const judged: Pick<BoundValueSchemas, 'settled'> | undefined = bound && {
			async settled(element, path) {
				const schema = await bound.settled(element, path, mode.signal);
				if (schema) used.set(path, { element, schema });
				return schema;
			},
		};
		const startValues = toPlain(start.values) as Record<string, unknown>;
		const plan = planFormValidation({
			steps: config.steps,
			values: startValues,
			names,
			exactNames: mode.exact,
			participation: start.participation,
		});
		const planned = [...new Set(plan.fields.map(({ fieldPath }) => fieldPath))];
		/** Joins `root` and `mode.signal` on first use: a check no rule gives a signal to never joins any. */
		let joined: AbortSignal | undefined;
		const checkSignal = (): AbortSignal => (joined ??= mode.signal ? AbortSignal.any([root, mode.signal]) : root);
		const owned = new Map<string, AbortController>();
		if (mode.record) {
			for (const path of planned) {
				fieldChecks.get(path)?.abort();
				const own = new AbortController();
				fieldChecks.set(path, own);
				owned.set(path, own);
			}
		}
		const run = mode.record
			? tracker.start(
					names?.map((name) => anchorOf(start.ids, name)),
					mode.exact === true,
					mode.signal,
				)
			: undefined;
		if (run) {
			commit({
				validating: planned.reduce((tree, path) => setSelfAt(tree, path, true, isArrayNow), state.validating),
			});
		}
		const finish = (extra: Partial<State> = {}): void => {
			if (!run) return;
			const resolveNow = (anchor: Parameters<typeof resolveAnchor>[0]) => resolveAnchor(anchor, state.ids);
			let validating = state.validating;
			for (const path of planned) {
				const current = resolveAnchor(anchorOf(start.ids, path), state.ids);
				if (current !== undefined && !tracker.superseded(run, current, resolveNow)) {
					validating = setSelfAt(validating, current, undefined, isArrayNow);
				}
			}
			tracker.finish(run);
			commit({ ...extra, validating });
		};
		let outcome: Awaited<ReturnType<typeof runValidationPlan>> | undefined;
		try {
			outcome = await unlessAborted(
				runValidationPlan(plan, {
					registry,
					debounceScope: mode.record ? debounceScope : createDebounceScope(),
					answerCache,
					bound: judged,
					signal: checkSignal,
					signalFor: (path) => {
						const own = owned.get(path);
						return own ? () => AbortSignal.any([checkSignal(), own.signal]) : checkSignal;
					},
				}),
				mode.signal,
			);
		} catch (error) {
			finish();
			throw error;
		}
		if (!outcome || mode.signal?.aborted || root.reason === UNMOUNTED) {
			finish();
			return 'overtaken';
		}
		const inScope = (path: string): boolean =>
			!names || (mode.exact ? names.includes(path) : names.some((name) => isWithin(path, name)));
		const found = createMap<PathFindings>();
		const at = (path: string): PathFindings => (found[path] ??= { errors: [], warnings: [] });
		for (const [path, issues] of Object.entries(outcome.issues)) {
			for (const raised of issues) {
				at(path)[raised.severity === 'warning' ? 'warnings' : 'errors'].push(ruleIssue(raised));
			}
		}
		for (const [path, fact] of entries(start.native)) {
			if (inScope(path) && !isPathExcluded(start.excluded, path))
				at(path).errors.push(nativeIssue(fact.validity));
		}
		const blocking = Object.values(found).some((entry) => entry.errors.length > 0);
		const failures = Object.values(outcome.failures).flat();
		const failure = failures[0];
		if (!mode.reject) {
			for (const unrun of failures) {
				logger.error(`A rule could not run during an automatic validation of '${unrun.path}'.`, {
					error: loggableError(unrun),
				});
			}
		}
		const unchecked = new Set(outcome.superseded);
		const notRead = new Set(outcome.skipped);

		if (!run || !startIndex) {
			if (failure && mode.reject) throw failure;
			const answeredByServer = entries(start.server).some(
				([path]) => inScope(path) && !isPathExcluded(start.excluded, path),
			);
			return !blocking && !answeredByServer && unchecked.size === 0 ? 'passed' : 'invalid';
		}
		if (tracker.outdated(run)) {
			finish();
			return 'overtaken';
		}

		const now = (path: string): string | undefined => resolveAnchor(anchorOf(start.ids, path), state.ids);
		const movedSince = (path: string): boolean => {
			const current = now(path);
			return current === undefined || !Object.is(readAt(state.values, current), readAt(start.values, path));
		};
		const factMoved = (path: string, current: string): boolean =>
			selfAt(start.native, path) !== selfAt(state.native, current);
		const dependencyChanged = (path: string): boolean =>
			startIndex.referencesOf(path).some((reference) => {
				const current = now(path);
				if (current === undefined) return true;
				return !Object.is(
					readAt(state.values, resolveFieldRef(reference, current)),
					readAt(start.values, resolveFieldRef(reference, path)),
				);
			});
		const lostContainer = (path: string): boolean =>
			path
				.split('.')
				.slice(0, -1)
				.some((_, depth, segments) => {
					const above = segments.slice(0, depth + 1).join('.');
					const current = now(above);
					return (
						current === undefined ||
						(isStructural(readAt(start.values, above)) && !isStructural(readAt(state.values, current)))
					);
				});
		/**
		 * Whether the check's list for the field is not the one it has now.
		 *
		 * @remarks
		 * A `bound.now` that throws for the list the field has now counts as moved: it runs where nothing clears the marks of
		 * the check, and the check that follows runs it inside its plan, which fails that one as a rule that cannot run.
		 */
		const listMoved = (path: string, current: string): boolean => {
			const before = used.get(path);
			if (!before) return false;
			try {
				return bound!.now(before.element, current) !== before.schema;
			} catch {
				return true;
			}
		};
		const outrun = (path: string, current: string): boolean =>
			listMoved(path, current) ||
			lostContainer(path) ||
			movedSince(path) ||
			tracker.superseded(run, current, (anchor) => resolveAnchor(anchor, state.ids)) ||
			dependencyChanged(path);
		const stale = (path: string, current: string | undefined): boolean =>
			current === undefined || outrun(path, current) || factMoved(path, current);
		const plannedSet = new Set(planned);
		const decided = [
			...new Set([
				...planned,
				...entries(start.validation)
					.map(([path]) => path)
					.filter(inScope),
				...Object.keys(found),
			]),
		].map((path) => ({ path, current: now(path) }));
		const excludedNow = (current: string): boolean => isPathExcluded(state.excluded, current);
		const exclusionChanged =
			start.exclusionVersion !== state.exclusionVersion &&
			(!names ||
				[...start.excluded, ...state.excluded].some((path) =>
					names.some((name) => isWithin(path, name) || isWithin(name, path)),
				));
		const scopeStale = (): boolean =>
			changedPaths(start.values, state.values).some(
				(changed) => !names || names.some((name) => isWithin(changed, name) || isWithin(name, changed)),
			) ||
			startIndex.watched.some(
				(watched) =>
					!Object.is(readAt(state.values, watched), readAt(start.values, watched)) &&
					startIndex.dependentsOf(watched).some(inScope),
			);
		const overtaken =
			unchecked.size > 0 ||
			exclusionChanged ||
			scopeStale() ||
			decided.some(
				({ path, current }) => (current === undefined || !excludedNow(current)) && stale(path, current),
			);
		if (mode.retry && overtaken) {
			return batch(() => {
				const again = names?.map((name) => now(name));
				finish();
				if (again?.some((name) => name === undefined)) return Promise.resolve('overtaken');
				return runValidation(again as string[] | undefined, { ...mode, retry: false });
			});
		}

		let validation = state.validation;
		let validated = state.validated;
		for (const { path, current } of decided) {
			if (current === undefined || excludedNow(current) || unchecked.has(path) || notRead.has(path)) continue;
			if (stale(path, current)) continue;
			const entry = found[path] as PathFindings | undefined;
			validation = setSelfAt(
				validation,
				current,
				reuseFinding(selfAt(validation, current), entry?.errors ?? NO_ISSUES, entry?.warnings ?? NO_ISSUES),
				isArrayNow,
			);
			if (plannedSet.has(path)) validated = setSelfAt(validated, current, true, isArrayNow);
		}
		let failed = state.failed;
		if (mode.markFailed) {
			failed = names
				? names.reduce((tree, name) => {
						const current = now(name);
						return current === undefined ? tree : markAt(tree, current, isArrayNow);
					}, failed)
				: setSelfAt(failed, '', true, isArrayNow);
		}
		finish({ validation, validated, failed });
		if (run) {
			const moved = decided.flatMap(({ path, current }) =>
				current !== undefined && listMoved(path, current) ? [current] : [],
			);
			recheck(moved).catch(() => logger.error('Checking a field again after its options changed failed.'));
		}
		if (overtaken) return 'overtaken';
		if (failure && mode.reject) throw failure;
		const scopeNow = names?.flatMap((name) => now(name) ?? []);
		const stillInScope = (path: string): boolean =>
			!scopeNow || (mode.exact ? scopeNow.includes(path) : scopeNow.some((name) => isWithin(path, name)));
		const passed = !blocking && !Object.keys(derive(state).errors).some(stillInScope);
		if (mode.submission && mode.submission.epoch === tracker.epoch()) {
			mode.submission.values = start.values;
			mode.submission.ids = start.ids;
			mode.submission.excluded = start.excluded;
		}
		return passed ? 'passed' : 'invalid';
	}

	/**
	 * Checks `paths` again, as the form does on its own for a field whose bound options changed.
	 *
	 * @remarks
	 * A path a check is running for is left to that check, which would otherwise be overtaken: it judges by the list it
	 * waits for, or finds at its end that the list it used was replaced and has it checked then.
	 */
	function recheck(paths: readonly string[]): Promise<unknown> {
		return runValidation(
			paths.filter((path) => !selfAt(state.validating, path)),
			{ record: true, markFailed: false, reject: true },
		);
	}

	let cachedIndex: { ids: State['ids']; shape: string; index: DependencyIndex } | undefined;

	/**
	 * The dependency index for the form's rows in `current`.
	 *
	 * @remarks
	 * The index depends on the elements, which never change, and on how many rows each array has, so it
	 * is rebuilt only when that row count signature changes. Writing a value, moving rows or adopting
	 * ids leaves it as it was; the signature is not even computed while the row ids are the same tree.
	 */
	function dependencyIndex(current: State = state): DependencyIndex {
		if (cachedIndex && cachedIndex.ids === current.ids) return cachedIndex.index;
		const lengths = flatRowIds(current);
		const shape = Object.keys(lengths)
			.map((path) => `${path}:${lengths[path].length}`)
			.toSorted()
			.join('|');
		if (cachedIndex?.shape === shape) {
			cachedIndex = { ...cachedIndex, ids: current.ids };
			return cachedIndex.index;
		}
		const index = buildDependencyIndex(elements, toPlain(current.values) as Record<string, unknown>, registry);
		cachedIndex = { ids: current.ids, shape, index };
		return index;
	}

	/** Names that must be validated after a change: the dependents of every watched path whose value moved. */
	function dependentsOfChange(previousValues: NullMap): string[] {
		const index = dependencyIndex();
		const changed = index.watched.filter(
			(path) => !Object.is(readAt(previousValues, path), readAt(state.values, path)),
		);
		return index
			.expand(changed)
			.filter((path) => shouldSurfaceDependentError({ touched: isTouched(path), submitted: isFailed(path) }));
	}

	/**
	 * Validates what a change calls for, without waiting for it.
	 *
	 * @remarks
	 * A changed path is validated with its descendants, or alone when `exact`: a row operation
	 * validates the array's own rules and leaves the rows, which the user has not reached, to their dependents.
	 * A rule that could not run is logged by the check itself; what can still reject is a bug in the
	 * validation, which is logged too.
	 */
	function afterChange(
		previousValues: NullMap,
		changes: readonly ChangedPath[],
		events: { readonly change: boolean; readonly blur: boolean } = { change: true, blur: false },
	): void {
		const names = new Set(dependentsOfChange(previousValues));
		const alone = new Set<string>();
		for (const { path, exact } of changes) {
			for (const self of validatedByChange(path, events)) (exact ? alone : names).add(self);
		}
		const quiet = { record: true, markFailed: false } as const;
		if (names.size > 0) validateQuietly([...names], quiet);
		if (alone.size > 0) validateQuietly([...alone], { ...quiet, exact: true });
	}

	/**
	 * The paths a change at `changedPath` validates by the mode.
	 *
	 * @remarks
	 * A change of the whole form, `''` from `setValues`, that the mode does not validate still validates each path a
	 * failed check or a blur marked when its own mode says so, as a `setValue` there would: only a marked path can
	 * answer differently from the form.
	 */
	function validatedByChange(
		changedPath: string,
		events: { readonly change: boolean; readonly blur: boolean },
	): string[] {
		const validates = (path: string): boolean =>
			(events.change && validatesOn('change', path)) || (events.blur && validatesOn('blur', path));
		if (validates(changedPath)) return [changedPath];
		if (changedPath !== '') return [];
		const marked = new Set([...entries(state.failed), ...entries(state.touched)].map(([path]) => path));
		return [...marked].filter(validates);
	}

	/**
	 * Rejects a path `setValue`, `write`, `blur` or `focus` may not write.
	 *
	 * @remarks A path must name rows its arrays have: rows are made with `fieldArray`, so a write cannot leave holes or rows without an id.
	 */
	function assertWritable(
		command: 'setValue' | 'write' | 'blur' | 'focus',
		path: string,
		values = state.values,
	): void {
		assertFieldPath(path, command);
		const missing = missingRow(path, values);
		if (missing) {
			throw new FormPathError(
				path,
				'missing-row',
				`${command}: '${path}' names row '${missing.segment}' of '${missing.above}', which has ${missing.length} rows; add rows with fieldArray.`,
			);
		}
	}

	function setValue(path: string, value: unknown): void {
		assertWritable('setValue', path);
		writeChange(path, value);
	}

	function setValues(values: Readonly<Record<string, unknown>>): readonly FormValueRefusal[] {
		const refused = refusedOnWrite('setValues', values);
		writeChange('', values);
		return refused;
	}

	/** Writes a branch as a change: it validates when the mode says so and re-validates the dependents. */
	function writeChange(path: string, value: unknown): void {
		batch(() => {
			const previousValues = write(path, value);
			if (previousValues) afterChange(previousValues, [{ path }]);
		});
	}

	/** What a write changes in a state: its values, and what every state tree holds of them. */
	type Change = Partial<State> & Pick<State, 'values'>;

	/** What replacing the branch at `path` of `from` changes, or `undefined` when it already holds the value. */
	function branchChange(from: State, path: string, value: unknown): Change | undefined {
		const branch = reconcile(readAt(from.values, path), toInternal(value));
		const values = setIn(from.values, path, branch);
		if (values === from.values) return undefined;
		const root = path.split('.')[0];
		return {
			values,
			ids: replaceIdsAt(from.ids, root, syncIds(idsAt(from.ids, root), readAt(values, root), mintId)),
			server: dropHostErrors(from.server, path, true),
			validation: conformAt(from.validation, path, branch),
			native: stable(from.native, conformAt(from.native, path, branch)),
			touched: conformAt(from.touched, path, branch),
			failed: conformAt(from.failed, path, branch),
			validated: conformAt(from.validated, path, branch),
			validating: conformAt(from.validating, path, branch),
		};
	}

	/**
	 * What giving the list at `path` of `from` the `rows` changes: one splice, applied to the values and to every state tree.
	 *
	 * @remarks
	 * Each state tree has one element per row, so a row's errors, native facts, touched marks, checks and
	 * pending marks are carried by moving the element; a row the operation adds has none.
	 */
	function rowsChange(from: State, path: string, rows: readonly RowEntry[]): Change {
		const order = rows.map((row) => row.from);
		const values = setIn(
			from.values,
			path,
			reconcile(
				readAt(from.values, path),
				rows.map((row) => row.value),
			),
		);
		const root = path.split('.')[0];
		const placed = replaceIdsAt(
			from.ids,
			path,
			rows.map((row) => row.node),
		);
		return {
			values,
			ids: replaceIdsAt(placed, root, syncIds(idsAt(placed, root), readAt(values, root), mintId)),
			server: reorderAt(dropHostErrors(from.server, path, false), path, order),
			validation: reorderAt(from.validation, path, order),
			native: reorderAt(from.native, path, order),
			touched: reorderAt(from.touched, path, order),
			failed: reorderAt(from.failed, path, order),
			validated: reorderAt(from.validated, path, order),
			validating: reorderAt(from.validating, path, order),
		};
	}

	/** Whose the fields are once `values` come from outside the form, in place of `previousValues`, `said` naming some. */
	const takenOver = (
		previousValues: NullMap,
		values: NullMap,
		said?: ReadonlyMap<string, boolean>,
	): Partial<State> => (defaultHooks ? { owned: defaultHooks.written(previousValues, values, said) } : {});

	/**
	 * Replaces the branch at a path already checked, `''` being the whole tree, and returns the values it replaced.
	 *
	 * @remarks Returns `undefined`, and commits nothing, when the branch already holds the value. A write that removes the row of the open visit, or of a queued command, ends it with no commit, as a row operation does. A write with no `defaults` is one from outside the form.
	 */
	function write(path: string, value: unknown, defaults?: NullMap): NullMap | undefined {
		const previousValues = state.values;
		const change = branchChange(state, path, value);
		if (!change) return undefined;
		commit({ ...change, ...(defaults ? { defaults } : takenOver(previousValues, change.values)) });
		dropMissingRows();
		return previousValues;
	}

	/** Whether the config makes `path` a list, whose array a write gives it as new rows. */
	function isList(path: string): boolean {
		let shape: SubmissionShape | undefined = submissionShape;
		for (const segment of path.split('.')) {
			if (shape?.kind === 'array') shape = shape.row;
			else if (shape?.kind === 'object' && Object.hasOwn(shape.fields, segment)) shape = shape.fields[segment];
			else return false;
		}
		return shape?.kind === 'array';
	}

	/**
	 * The one visit the form is in: the path the user is in, who moved there, and the value it held on arrival.
	 *
	 * @remarks `at` is internal, so the comparison with the value now is the one `dirty` makes.
	 */
	let visit: { path: string; readonly source: FormFieldSource; at: unknown } | undefined;

	/**
	 * A `focus` or `blur` that has not finished: where its row is now, or none once the row is gone.
	 *
	 * @remarks A command is keyed by a row path, which means another row once a row operation has moved the rows, so the container follows it exactly as it follows the open visit.
	 */
	interface Command {
		path: string | undefined;
		readonly run: (path: string, command: Command) => void;
	}

	/** How many notifications of subscribers or field events are being delivered, so a command a listener issues can wait for them. */
	let dispatching = 0;
	const waiting: Command[] = [];
	const running: Command[] = [];

	/**
	 * Runs `work` as one delivery of notifications; the commands queued while it ran are run when the outermost one has ended.
	 *
	 * @remarks A delivery that throws drops the queue, so a command is never run on behalf of a delivery that failed.
	 */
	function dispatch<T>(work: () => T): T {
		dispatching += 1;
		let completed = false;
		try {
			const result = work();
			completed = true;
			return result;
		} finally {
			dispatching -= 1;
			if (dispatching === 0) {
				if (completed) {
					while (waiting.length > 0) runCommand(waiting.shift());
				} else {
					waiting.length = 0;
				}
			}
		}
	}

	/** Runs a command unless its row is gone, with the command listed as running so a row operation it provokes still moves it. */
	function runCommand(command: Command | undefined): void {
		if (!command || command.path === undefined || missingRow(command.path, state.values)) return;
		running.push(command);
		try {
			command.run(command.path, command);
		} finally {
			running.splice(running.indexOf(command), 1);
		}
	}

	/**
	 * Runs a `focus` or `blur` now, or after the notification that is being delivered when a listener issued it.
	 *
	 * @remarks
	 * A command finishes its whole state change, the visit included, before it notifies anyone, so what a
	 * listener sees is final. A listener that moves focus is a new command on that final state, run in order once
	 * the delivery is over, so a visit that was published is the open one until it ends the usual way. Until it
	 * runs it follows its row as the visit does, and it does nothing when the row is gone by then, so it never
	 * resolves by index alone.
	 */
	function whenIdle(path: string, run: Command['run']): void {
		const command: Command = { path, run };
		if (dispatching === 0) return runCommand(command);
		waiting.push(command);
	}

	/** Applies `change` to the path of every command that has not finished. */
	function eachCommand(change: (path: string) => string | undefined): void {
		for (const command of [...waiting, ...running]) {
			if (command.path !== undefined) command.path = change(command.path);
		}
	}

	/** The commit that ending the visit says, when its value is not the one the visit began with. */
	function endVisit(): FormFieldEvent[] {
		if (!visit) return [];
		const { path, source, at } = visit;
		visit = undefined;
		const value = readAt(state.values, path);
		if (dirtyTree(value, at) === undefined) return [];
		return [{ type: 'commit', path, value: toPlain(value), previous: toPlain(at), source }];
	}

	/** Starts the visit over from the value now: a write that is not the user's, such as a reset or a row operation, is no commit. */
	function rebaseVisit(): void {
		if (visit) visit.at = readAt(state.values, visit.path);
	}

	/** Ends the visit, with no commit, and drops the commands, of a path whose row the form no longer has: the field is gone. */
	function dropMissingRows(): void {
		if (visit && missingRow(visit.path, state.values)) visit = undefined;
		eachCommand((path) => (missingRow(path, state.values) ? undefined : path));
	}

	/**
	 * Follows the open visit to where a row operation put its row, then starts it over from the value there.
	 *
	 * @remarks
	 * `order` is the one the per-path state moves by: the row now at index `i` was at `order[i]`. A visit in a
	 * row the operation removed is over, with no commit: the field it was in is gone. A visit of the array
	 * itself, or of a path the array is in, is started over, since the operation changed its value. An operation
	 * on any other array leaves the visit alone.
	 */
	function followVisit(array: string, order: ReadonlyArray<number | undefined>): void {
		eachCommand((path) => movedPath(path, array, order));
		if (!visit) return;
		if (visit.path === array || array.startsWith(`${visit.path}.`)) return rebaseVisit();
		if (!visit.path.startsWith(`${array}.`)) return;
		const moved = movedPath(visit.path, array, order);
		if (moved === undefined) {
			visit = undefined;
			return;
		}
		visit.path = moved;
		rebaseVisit();
	}

	/**
	 * Ends the visit if it is the path's, then marks `path` touched and starts the validation the mode asks of a blur.
	 *
	 * @remarks The visit is over, and its commit is captured, before any subscriber is notified, so a subscriber that writes or resets on seeing the path touched cannot change what the visit committed.
	 *
	 * @returns The events of the end of the visit, to publish once the whole command is done.
	 */
	function leave(path: string): FormFieldEvent[] {
		const events = visit?.path === path ? endVisit() : [];
		batch(() => {
			commit({ touched: markAt(state.touched, path, isArrayNow) });
			afterChange(state.values, [{ path }], { change: false, blur: true });
		});
		return events;
	}

	/** Delivers field events to the listeners, in order, as one delivery. */
	function publish(events: readonly FormFieldEvent[]): void {
		for (const event of events) for (const listener of fieldListeners) listener(event);
	}

	function focus(path: string, { source }: { readonly source: FormFieldSource }): void {
		assertWritable('focus', path);
		whenIdle(path, (at, command) =>
			dispatch(() => {
				if (visit?.path === at) return;
				const events = visit ? leave(visit.path) : [];
				const target = command.path;
				if (target === undefined || missingRow(target, state.values)) return publish(events);
				visit = { path: target, source, at: readAt(state.values, target) };
				publish([...events, { type: 'focus', path: target, source }]);
			}),
		);
	}

	function blur(path: string): void {
		assertWritable('blur', path);
		whenIdle(path, (at) => dispatch(() => publish(leave(at))));
	}

	/** The array at `path` as rows with their ids, minting an id for a row that has none. */
	function rowsAt(path: string): RowEntry[] {
		const value = readAt(state.values, path);
		const rows = Array.isArray(value) ? value : [];
		const nodes = idsAt(state.ids, path);
		return rows.map((row, index) => ({
			from: index,
			value: row,
			node: (Array.isArray(nodes) ? (nodes as readonly RowNode[])[index] : undefined) ?? {
				id: mintId(),
				below: syncIds(undefined, row, mintId),
			},
		}));
	}

	/** Writes the rows an operation produced. */
	function commitRows(path: string, rows: readonly RowEntry[]): void {
		const previousValues = state.values;
		const change = rowsChange(state, path, rows);
		batch(() => {
			commit({ ...takenOver(previousValues, change.values), ...change });
			afterChange(previousValues, [{ path, exact: true }]);
			followVisit(
				path,
				rows.map((row) => row.from),
			);
		});
	}

	const fresh = (value: unknown): RowEntry => {
		const internal = toInternal(value);
		return { value: internal, node: { id: mintId(), below: syncIds(undefined, internal, mintId) } };
	};

	const fieldArrays = new Map<string, FieldArrayCommands>();
	function fieldArray(path: string): FieldArrayCommands {
		const known = fieldArrays.get(path);
		if (known) return known;
		assertFieldPath(path, 'fieldArray');
		const insert = (index: number, value: unknown): void => {
			const rows = rowsAt(path);
			const added = asRows(value);
			if (!Number.isInteger(index) || index < 0 || index > rows.length || added.length === 0) return;
			rows.splice(index, 0, ...added.map(fresh));
			commitRows(path, rows);
		};
		const rearrange = (indexes: number[], change: (rows: RowEntry[]) => RowEntry[]): void => {
			const rows = rowsAt(path);
			if (!indexes.every((index) => isRow(index, rows.length))) return;
			commitRows(path, change(rows));
		};
		const commands: FieldArrayCommands = {
			append: (value) => insert(rowsAt(path).length, value),
			prepend: (value) => insert(0, value),
			insert,
			swap: (indexA, indexB) =>
				rearrange([indexA, indexB], (rows) => {
					[rows[indexA], rows[indexB]] = [rows[indexB], rows[indexA]];
					return rows;
				}),
			move: (indexA, indexB) =>
				rearrange([indexA, indexB], (rows) => {
					rows.splice(indexB, 0, ...rows.splice(indexA, 1));
					return rows;
				}),
			update: (index, value) =>
				rearrange([index], (rows) => {
					rows[index] = fresh(value);
					return rows;
				}),
			replace: (values) => commitRows(path, values.map(fresh)),
			remove: (index) => {
				const rows = rowsAt(path);
				if (index === undefined) return rows.length > 0 ? commitRows(path, []) : undefined;
				const removed = new Set((Array.isArray(index) ? index : [index]).filter((i) => isRow(i, rows.length)));
				if (removed.size > 0)
					commitRows(
						path,
						rows.filter((_, position) => !removed.has(position)),
					);
			},
		};
		fieldArrays.set(path, commands);
		return commands;
	}

	let latestSubmission: SubmissionRecord | undefined;

	/** Whether the target of a server error, and the values its path's rules read, are as they were when the submission began. */
	function targetUnchanged(record: SubmissionRecord, was: string, now: string, index: DependencyIndex): boolean {
		if (was === '') return Object.is(record.values, state.values);
		if (!Object.is(readAt(record.values, was), readAt(state.values, now))) return false;
		return index
			.referencesOf(now)
			.every((reference) =>
				Object.is(
					readAt(record.values, resolveFieldRef(reference, was)),
					readAt(state.values, resolveFieldRef(reference, now)),
				),
			);
	}

	/** Reports facts for the paths the container holds, in one commit and one validation run. */
	function reportNative(facts: Readonly<Record<string, NativeValidity | null>>): void {
		const reported = Object.entries(facts);
		for (const [path] of reported) assertFieldPath(path, 'reportNative');
		let native = state.native;
		const changed: string[] = [];
		for (const [path, validity] of reported) {
			if (!declaredPaths(state.values).has(path)) continue;
			const next = withFact(native, path, validity, state.values);
			if (next === native) continue;
			native = next;
			changed.push(path);
		}
		if (changed.length === 0) return;
		batch(() => {
			commit({ native });
			const again = changed.filter(
				(path) =>
					hasMarkAround(state.validated, path) || hasMarkAround(state.validating, path) || isFailed(path),
			);
			if (again.length > 0) validateQuietly(again, { record: true, markFailed: false });
		});
	}

	/**
	 * Applies the server's answer to the submission `record`, if it is still the latest.
	 *
	 * @remarks The paths are checked first, so a bad one throws whether or not the answer would apply.
	 */
	function setServerErrors(record: SubmissionRecord, errors: FormStateErrorsInput): void {
		const submitted = submittedTree(record);
		const declared = declaredPaths(submitted);
		const given: Array<readonly [string, Issues]> = [];
		const undeclared: FormStateIssue[] = [];
		for (const [path, input] of Object.entries(errors)) {
			if (path !== FORM_ROOT) assertFieldPath(path, 'setServerErrors');
			assertRowsExist(path, submitted);
			const issues = serverIssues(input);
			if (path === FORM_ROOT) given.push([path, issues]);
			else if (declared.has(path)) given.push([toFormPath(record, path), issues]);
			else undeclared.push(...issues);
		}
		const root = given.findIndex(([path]) => path === FORM_ROOT);
		if (undeclared.length > 0) {
			if (root < 0) given.push([FORM_ROOT, undeclared]);
			else given[root] = [FORM_ROOT, [...given[root][1], ...undeclared]];
		}
		if (record !== latestSubmission) return;
		const index = dependencyIndex();
		const known = state.server;
		const applied: Array<[string, ServerEntry]> = [];
		for (const [path, issues] of given) {
			if (issues.length === 0) continue;
			const was = internalPath(path);
			const where = resolveAnchor(anchorOf(record.ids, was), state.ids);
			if (where === undefined || !targetUnchanged(record, was, where, index)) continue;
			const dependencies = where === '' ? [] : dependenciesOf(where, state.values, index);
			const previous = selfAt(known, where);
			const kept = reuseIssues(previous?.issues, issues);
			applied.push([
				where,
				previous &&
				previous.issues === kept &&
				previous.dependencies.length === dependencies.length &&
				previous.dependencies.every(
					(one, position) =>
						one.reference === dependencies[position].reference &&
						Object.is(one.value, dependencies[position].value),
				)
					? previous
					: { issues: kept, dependencies },
			]);
		}
		commit({ server: stable(known, fromEntries(applied, isArrayNow)) });
	}

	/** What a submission is about: the values, rows and exclusions held now. */
	const captureSubmission = (): SubmissionRecord => ({
		values: state.values,
		ids: state.ids,
		excluded: state.excluded,
		payload: config.payload ?? NO_PAYLOAD,
		shape: submissionShape,
		epoch: tracker.epoch(),
	});

	const validate = async (
		paths: readonly string[] | undefined,
		signal?: AbortSignal,
	): Promise<FormValidateResult> => ({
		outcome: await runValidation(paths, {
			record: true,
			markFailed: true,
			retry: true,
			reject: true,
			settle: true,
			signal,
		}),
	});

	async function submit(
		{ strict = false, values }: FormSubmitOptions = {},
		signal?: AbortSignal,
	): Promise<FormSubmitResult> {
		const reserved = values === undefined ? [] : refusedOnWrite('submit', values);
		let record = captureSubmission();
		const outcome = await batch(() => {
			if (values !== undefined) {
				write('', values);
				record = captureSubmission();
			}
			latestSubmission = record;
			commit({ server: undefined });
			return runValidation(undefined, {
				record: true,
				markFailed: true,
				retry: values === undefined,
				reject: true,
				submission: record,
				settle: true,
				signal,
			});
		});
		if (latestSubmission !== record || outcome === 'overtaken') return { outcome: 'overtaken' };
		const stripped = strict ? refusedKeys(record) : [];
		const refused = strict
			? [...reserved.filter(({ path }) => !stripped.some((key) => isWithin(path, key.path))), ...stripped]
			: undefined;
		if (outcome === 'passed' && !refused?.length) {
			return {
				outcome,
				values: submittedValues(record),
				setServerErrors: (errors) => setServerErrors(record, errors),
			};
		}
		return refused ? { outcome: 'invalid', refused } : { outcome: 'invalid' };
	}

	if (options.serverErrors !== undefined) {
		const record = captureSubmission();
		latestSubmission = record;
		setServerErrors(record, options.serverErrors);
		serverSnapshot = snapshot;
	}

	const container: RuntimeContainer = {
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getSnapshot: () => snapshot,
		getServerSnapshot: () => serverSnapshot,
		getValue: (path) => toPlain(readAt(state.values, path)),
		subscribeFieldEvents(listener) {
			fieldListeners.add(listener);
			return () => {
				fieldListeners.delete(listener);
			};
		},
		setValue,
		setValues,
		write(items) {
			const previousValues = state.values;
			let draft = state;
			let change: Partial<State> = {};
			const changed: ChangedPath[] = [];
			const replaced: { readonly path: string; readonly order: ReadonlyArray<number | undefined> }[] = [];
			const said = new Map<string, boolean>();
			for (const { path, value, owned } of items) {
				assertWritable('write', path, draft.values);
				if (owned !== undefined) said.set(path, owned);
				const rows = Array.isArray(value) && isList(path) ? value.map(fresh) : undefined;
				const next = rows ? rowsChange(draft, path, rows) : branchChange(draft, path, value);
				if (!next) continue;
				draft = { ...draft, ...next };
				change = { ...change, ...next };
				changed.push({ path, exact: rows !== undefined });
				if (rows) replaced.push({ path, order: rows.map((row) => row.from) });
			}
			batch(() => {
				commit({ ...change, ...takenOver(previousValues, draft.values, said) });
				dropMissingRows();
				if (draft.values !== previousValues) afterChange(previousValues, changed);
				for (const { path, order } of replaced) followVisit(path, order);
			});
		},
		focus,
		blur,
		getFocusedPath: () => visit?.path,
		reportNative,
		reset(values, resetOptions) {
			const defaults = values ? toInternalRecord(values) : state.defaults;
			const owned = readOwned(resetOptions?.owned);
			tracker.reset();
			abortChecks();
			answerCache = new Map();
			latestSubmission = undefined;
			const kept = defaultHooks?.reset(values, owned);
			batch(() => {
				commit({
					values: defaults,
					defaults,
					validation: undefined,
					server: undefined,
					native: undefined,
					touched: undefined,
					failed: undefined,
					validated: undefined,
					validating: undefined,
					ids: syncIds(undefined, defaults, mintId),
					generation: state.generation + 1,
					owned: kept,
				});
				dropMissingRows();
				rebaseVisit();
			});
		},
		validate,
		checkValidity: async (paths) =>
			(await runValidation(paths, { record: false, markFailed: false, reject: true, settle: true })) === 'passed',
		submit,
		fieldArray,
	};
	const internals: ContainerInternals = {
		recheck,
		abortChecks: () => abortChecks(UNMOUNTED),
		bind(hooks) {
			defaultHooks = hooks;
			hooks.follow();
			serverSnapshot = snapshot;
		},
		state: () => state,
		write,
		moved(path, previousValues) {
			if (visit && isWithin(visit.path, path)) rebaseVisit();
			const names = dependentsOfChange(previousValues);
			if (hasMarkAround(state.validated, path) || hasMarkAround(state.validating, path) || isFailed(path)) {
				names.push(path);
			}
			if (names.length > 0) validateQuietly(names, { record: true, markFailed: false });
		},
		commit,
		batch,
	};
	return { container, internals };
}
