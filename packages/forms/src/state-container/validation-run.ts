import {
	isPathExcluded,
	planFormValidation,
	runValidationPlan,
	type ValidationIssue,
	type ValidationStep,
} from '../engine/value-validation.js';
import { createDebounceScope } from '../lib/debounce.js';
import { loggableError, logger } from '../lib/logger.js';
import type { DependencyIndex } from '../schemas/validation/dependencies.js';
import type { AsyncAnswerCache } from '../schemas/validation/types.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import { arrayIn, type Finding, type NativeFact, type State } from './container-state.js';
import { issue, NO_ISSUES, sameIssues, type Issues } from './issues.js';
import { anchorOf, resolveAnchor, type RowAnchor } from './row-ids.js';
import { freshnessOf } from './run-freshness.js';
import { createRunTracker } from './stale-results.js';
import { entries, markAt, selfAt, setSelfAt, setSelfEach, type Tree } from './state-tree.js';
import type { SubmissionRecord } from './submission.js';
import type { BoundValueSchemas, FormStateIssue, FormValidateResult, NativeValidity } from './types.js';
import { createMap, isWithin, toPlain, type NullMap } from './value-tree.js';

export type Outcome = FormValidateResult['outcome'];

/** The reason a runtime gives when it aborts the checks of a container as it unmounts, so they end at once and are not run again. */
const UNMOUNTED = 'unmounted';

/** How one check runs. */
export interface ValidationMode {
	/** Writes the result, tracks it against later requests and marks its paths pending; a silent check does none of that. */
	readonly record?: boolean;
	/** Starts re-validation by `reValidateMode` for the paths when they fail. */
	readonly markFailed?: boolean;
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

/** A check the application asked for and awaits. */
export const EXPLICIT: ValidationMode = { record: true, markFailed: true, retry: true, reject: true, settle: true };

/** What a check reads of the form it validates, and what it writes there. */
export interface ValidatedForm {
	readonly steps: readonly ValidationStep[];
	readonly registry: ValidationRegistry;
	/** The derivations the elements bind props to, whose answers a field is judged by. */
	readonly bound?: BoundValueSchemas;
	/** The state now; a check reads it when it starts and again when its rules have answered. */
	readonly state: () => State;
	readonly dependencyIndex: () => DependencyIndex;
	/** The paths that show an error now. */
	readonly errorPaths: () => readonly string[];
	/** What a check of `names` waits for before it reads the values, or `undefined` to read them at once. */
	readonly settleDefaults: (
		names: readonly string[] | undefined,
		exact: boolean,
		signal?: AbortSignal,
	) => Promise<unknown> | undefined;
	/** The only things a check writes: the marks of the paths it is running for, then what it found. */
	readonly commit: (change: Partial<Pick<State, 'validating' | 'validation' | 'validated' | 'failed'>>) => void;
	/** Makes every commit of `work` one notification. */
	readonly batch: <T>(work: () => T) => T;
}

/** Runs the checks of a form. */
export interface Validator {
	/** Validates `names`, the whole form when omitted and nothing when empty. */
	readonly run: (names: readonly string[] | undefined, mode: ValidationMode) => Promise<Outcome>;
	/** Starts a recorded check nobody awaits, which logs a rule that could not run and never rejects for it. */
	readonly check: (names: readonly string[], exact?: boolean) => void;
	/** Checks `paths` again, as the form does on its own for a field whose bound options changed. */
	readonly recheck: (paths: readonly string[]) => Promise<unknown>;
	/** Drops the result of every recorded check in flight, and aborts its signal. */
	readonly reset: () => void;
	/** Aborts every check in flight, silent ones too, as a runtime does when it unmounts. */
	readonly unmount: () => void;
	/** How many resets there have been. */
	readonly epoch: () => number;
}

/** What a check found for one path. */
interface PathFindings {
	readonly errors: FormStateIssue[];
	readonly warnings: FormStateIssue[];
}

const ruleIssue = (found: ValidationIssue): FormStateIssue =>
	issue(found.type, 'validation', { ruleId: found.ruleId, params: found.params, message: found.message });

const nativeIssue = (validity: NativeValidity): FormStateIssue =>
	issue(validity.type, 'native', { params: validity.params, message: validity.message });

/** What a check found for each path: what its rules raised, then the native fact of each path it covered. */
function findingsOf(
	raisedByPath: Readonly<Record<string, readonly ValidationIssue[]>>,
	scope: { readonly native: Tree<NativeFact>; readonly excluded: readonly string[] },
	inScope: (path: string) => boolean,
): NullMap<PathFindings> {
	const found = createMap<PathFindings>();
	const at = (path: string): PathFindings => (found[path] ??= { errors: [], warnings: [] });
	for (const [path, issues] of Object.entries(raisedByPath)) {
		for (const raised of issues) {
			at(path)[raised.severity === 'warning' ? 'warnings' : 'errors'].push(ruleIssue(raised));
		}
	}
	for (const [path, fact] of entries(scope.native)) {
		if (inScope(path) && !isPathExcluded(scope.excluded, path)) at(path).errors.push(nativeIssue(fact.validity));
	}
	return found;
}

/** What to record for a path: `previous` when `found` reports the same, `undefined` when it reports nothing. */
function reuseFinding(previous: Finding | undefined, found: PathFindings | undefined): Finding | undefined {
	const errors: Issues = found?.errors ?? NO_ISSUES;
	const warnings: Issues = found?.warnings ?? NO_ISSUES;
	if (errors.length === 0 && warnings.length === 0) return undefined;
	if (previous && sameIssues(previous.errors, errors) && sameIssues(previous.warnings, warnings)) return previous;
	return Object.freeze({
		errors: errors.length === 0 ? NO_ISSUES : Object.freeze([...errors]),
		warnings: warnings.length === 0 ? NO_ISSUES : Object.freeze([...warnings]),
	});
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

/**
 * The signals of the checks in flight.
 *
 * @remarks
 * `recorded` is aborted by a reset or an unmount, and `silent`, of a check that records nothing, only by an unmount;
 * the checks that start afterwards get a new one. Each field also has the signal of its latest recorded check, so that a
 * newer check of it ends what the older one is still waiting for. A check that ends lets its signals go: aborting one
 * that nothing waits for costs an error object per field on every submit.
 */
function createCheckSignals() {
	let recorded = new AbortController();
	let silent = new AbortController();
	const fieldChecks = new Map<string, AbortController>();
	function abort(reason?: typeof UNMOUNTED): void {
		const ending = recorded;
		recorded = new AbortController();
		fieldChecks.clear();
		ending.abort(reason);
		if (reason === UNMOUNTED) {
			const quiet = silent;
			silent = new AbortController();
			quiet.abort(reason);
		}
	}
	return {
		abort,
		rootOf: (record: boolean | undefined): AbortSignal => (record ? recorded : silent).signal,
		/** Takes `paths` over from the checks in flight that have them, and gives one check what ends each. */
		claim(paths: readonly string[]): ReadonlyMap<string, AbortController> {
			const claimed = new Map<string, AbortController>();
			for (const path of paths) {
				fieldChecks.get(path)?.abort();
				const controller = new AbortController();
				fieldChecks.set(path, controller);
				claimed.set(path, controller);
			}
			return claimed;
		},
		/** Lets go of the fields a check claimed that no newer check has taken over, once nothing of it waits. */
		release(claimed: ReadonlyMap<string, AbortController>): void {
			for (const [path, controller] of claimed) {
				if (fieldChecks.get(path) === controller) fieldChecks.delete(path);
			}
		},
	};
}

/**
 * The lists a check judges fields by, which derivations give and may replace while it runs.
 */
function boundLists(bound: BoundValueSchemas | undefined, signal: AbortSignal | undefined) {
	const used = new Map<string, { readonly element: object; readonly schema: unknown }>();
	const judged: Pick<BoundValueSchemas, 'settled'> | undefined = bound && {
		async settled(element, path) {
			const schema = await bound.settled(element, path, signal);
			if (schema) used.set(path, { element, schema });
			return schema;
		},
	};
	return {
		judged,
		/**
		 * Whether the check's list for the field is not the one it has now.
		 *
		 * @remarks
		 * A `bound.now` that throws for the list the field has now counts as moved: it runs where nothing clears the marks of
		 * the check, and the check that follows runs it inside its plan, which fails that one as a rule that cannot run.
		 */
		moved(path: string, current: string): boolean {
			const before = used.get(path);
			if (!before) return false;
			try {
				return bound!.now(before.element, current) !== before.schema;
			} catch {
				return true;
			}
		},
	};
}

/**
 * The checks of one form.
 *
 * @remarks
 * A check records its scope when it starts: the values and native facts it reads, the values its
 * rules depend on, the rows by id, the exclusions and the reset generation. A silent check answers for
 * that scope as it was, and for the server errors then too. A recorded result is applied path by path,
 * at the place its fields have now, and dropped for a path that changed meanwhile (see {@link freshnessOf}).
 * A reset drops the whole result, nothing is run again, and the call is `'overtaken'`. When the scope was
 * overtaken otherwise, an explicit check runs once more over the same rows, wherever they are by then, and is
 * `'overtaken'` when that one is overtaken too or a row it was asked about is gone. A silent check is never
 * overtaken by a reset: it answers for the state it started from.
 *
 * A check that waits for derived defaults waits until no derivation it needs is running, since what it waited for may
 * have been asked again by the time it resumes, and is `'overtaken'` when a reset came or `mode.signal` aborted
 * meanwhile. It reads the state in the turn of its last look at them, with no `await` between: a change that came in
 * between would be read before the defaults have followed it. A check whose signal aborts ends at once: it releases its `validating` marks, records nothing, whatever its
 * rules answer afterwards, and is not run again.
 *
 * The rules of a field are given a signal that aborts when the check is overtaken (a recorded check of the same field
 * started later), when the form is reset (not for a silent check), when the runtime unmounts and when `mode.signal`
 * aborts, so a request a rule made through its `fetch` ends with it. An unmount ends the check like an abort of
 * `mode.signal`; a reset leaves a recorded check to the tracker, which drops the result.
 *
 * Recorded checks share one debounce scope. Each silent check gets a scope of its own, so it neither replaces a
 * debounced call of the validation that writes errors nor another check's, and answers for the value it was called with.
 */
export function createValidator(form: ValidatedForm): Validator {
	const { state, commit } = form;
	const tracker = createRunTracker();
	const signals = createCheckSignals();
	const debounceScope = createDebounceScope();
	/** Replaced by a reset, not emptied: a check still in flight then writes into the one it started with. */
	let answerCache: AsyncAnswerCache = new Map();

	/** Where the rows of an anchor are now. */
	const resolveNow = (anchor: RowAnchor): string | undefined => resolveAnchor(anchor, state().ids);

	/**
	 * Registers a recorded check of `planned`, which takes those fields over from the checks in flight, and marks them pending.
	 *
	 * @returns What only a recorded check has: `finish` ends it, and releases the marks no later check has taken over in
	 * the commit of what it found.
	 */
	function record(
		planned: readonly string[],
		names: readonly string[] | undefined,
		mode: ValidationMode,
		now: (path: string) => string | undefined,
	) {
		const { ids } = state();
		const index = form.dependencyIndex();
		const claimed = signals.claim(planned);
		const started = tracker.start(
			names?.map((name) => anchorOf(ids, name)),
			mode.exact === true,
			mode.signal,
		);
		const superseded = (current: string): boolean => tracker.superseded(started, current, resolveNow);
		const marked = (paths: readonly string[], mark: true | undefined) =>
			setSelfEach(
				state().validating,
				paths.map((path) => [path, mark]),
				arrayIn(state().values),
			);
		commit({ validating: marked(planned, true) });
		return {
			index,
			claimed,
			superseded,
			outdated: () => tracker.outdated(started),
			finish(found: Parameters<ValidatedForm['commit']>[0] = {}): void {
				const released = planned.flatMap((path) => {
					const current = now(path);
					return current !== undefined && !superseded(current) ? [current] : [];
				});
				signals.release(claimed);
				tracker.finish(started);
				commit({ ...found, validating: marked(released, undefined) });
			},
		};
	}

	async function run(names: readonly string[] | undefined, mode: ValidationMode): Promise<Outcome> {
		if (names?.length === 0) return 'passed';
		const root = signals.rootOf(mode.record);
		if (mode.settle) {
			const { generation } = state();
			const waiting = () => form.settleDefaults(names, mode.exact === true, mode.signal);
			for (let settling = waiting(); settling; settling = waiting()) {
				const settled = await settling.then(
					() => true,
					() => false,
				);
				if (!settled || state().generation !== generation) return 'overtaken';
			}
			if (root.reason === UNMOUNTED) return 'overtaken';
		}
		const start = state();
		const now = (path: string): string | undefined => resolveNow(anchorOf(start.ids, path));
		const lists = boundLists(form.bound, mode.signal);
		const plan = planFormValidation({
			steps: form.steps,
			values: toPlain(start.values) as Record<string, unknown>,
			names,
			exactNames: mode.exact,
			participation: start.participation,
		});
		const planned = [...new Set(plan.fields.map(({ fieldPath }) => fieldPath))];
		/** Joins `root` and `mode.signal` on first use: a check no rule gives a signal to never joins any. */
		let joined: AbortSignal | undefined;
		const checkSignal = (): AbortSignal => (joined ??= mode.signal ? AbortSignal.any([root, mode.signal]) : root);
		const recorded = mode.record ? record(planned, names, mode, now) : undefined;
		let outcome: Awaited<ReturnType<typeof runValidationPlan>> | undefined;
		try {
			outcome = await unlessAborted(
				runValidationPlan(plan, {
					registry: form.registry,
					debounceScope: recorded ? debounceScope : createDebounceScope(),
					answerCache,
					bound: lists.judged,
					signal: checkSignal,
					signalFor: (path) => {
						const field = recorded?.claimed.get(path);
						return field ? () => AbortSignal.any([checkSignal(), field.signal]) : checkSignal;
					},
				}),
				mode.signal,
			);
		} catch (error) {
			recorded?.finish();
			throw error;
		}
		if (!outcome || mode.signal?.aborted || root.reason === UNMOUNTED) {
			recorded?.finish();
			return 'overtaken';
		}
		const covers = (scope: readonly string[] | undefined, path: string): boolean =>
			!scope || (mode.exact ? scope.includes(path) : scope.some((name) => isWithin(path, name)));
		const inScope = (path: string): boolean => covers(names, path);
		const found = findingsOf(outcome.issues, start, inScope);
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

		if (!recorded) {
			if (failure && mode.reject) throw failure;
			const answeredByServer = entries(start.server).some(
				([path]) => inScope(path) && !isPathExcluded(start.excluded, path),
			);
			return !blocking && !answeredByServer && unchecked.size === 0 ? 'passed' : 'invalid';
		}
		if (recorded.outdated()) {
			recorded.finish();
			return 'overtaken';
		}

		const end = state();
		const freshness = freshnessOf({
			start,
			end,
			index: recorded.index,
			names,
			inScope,
			now,
			replaced: (path, current) => lists.moved(path, current) || recorded.superseded(current),
		});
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
		const overtaken = unchecked.size > 0 || freshness.overtaken(decided);
		if (mode.retry && overtaken) {
			return form.batch(() => {
				const again = names?.map(now);
				recorded.finish();
				if (again?.some((name) => name === undefined)) return Promise.resolve('overtaken');
				return run(again as string[] | undefined, { ...mode, retry: false });
			});
		}

		const findings: Array<[string, Finding | undefined]> = [];
		const checked: Array<[string, true]> = [];
		for (const one of decided) {
			const { path, current } = one;
			if (current === undefined || isPathExcluded(end.excluded, current)) continue;
			if (unchecked.has(path) || notRead.has(path) || freshness.stale(one)) continue;
			findings.push([current, reuseFinding(selfAt(end.validation, current), found[path])]);
			if (plannedSet.has(path)) checked.push([current, true]);
		}
		const isArrayNow = arrayIn(end.values);
		let { failed } = end;
		if (mode.markFailed) {
			failed = names
				? names.reduce((tree, name) => {
						const current = now(name);
						return current === undefined ? tree : markAt(tree, current, isArrayNow);
					}, failed)
				: setSelfAt(failed, '', true, isArrayNow);
		}
		recorded.finish({
			validation: setSelfEach(end.validation, findings, isArrayNow),
			validated: setSelfEach(end.validated, checked, isArrayNow),
			failed,
		});
		const relisted = decided.flatMap(({ path, current }) =>
			current !== undefined && lists.moved(path, current) ? [current] : [],
		);
		recheck(relisted).catch(() => logger.error('Checking a field again after its options changed failed.'));
		if (overtaken) return 'overtaken';
		if (failure && mode.reject) throw failure;
		const scopeNow = names?.flatMap((name) => now(name) ?? []);
		const passed = !blocking && !form.errorPaths().some((path) => covers(scopeNow, path));
		if (mode.submission && mode.submission.epoch === tracker.epoch()) {
			mode.submission.values = start.values;
			mode.submission.ids = start.ids;
			mode.submission.excluded = start.excluded;
		}
		return passed ? 'passed' : 'invalid';
	}

	/**
	 * @remarks
	 * A path a check is running for is left to that check, which would otherwise be overtaken: it judges by the list it
	 * waits for, or finds at its end that the list it used was replaced and has it checked then.
	 */
	function recheck(paths: readonly string[]): Promise<unknown> {
		return run(
			paths.filter((path) => !selfAt(state().validating, path)),
			{ record: true, reject: true },
		);
	}

	return {
		run,
		recheck,
		check(names, exact) {
			run(names, { record: true, exact }).catch((error: unknown) => {
				logger.error('A validation the form state container started on its own failed.', {
					error: loggableError(error),
				});
			});
		},
		reset() {
			tracker.reset();
			signals.abort();
			answerCache = new Map();
		},
		unmount: () => signals.abort(UNMOUNTED),
		epoch: tracker.epoch,
	};
}
