import {
	isPathExcluded,
	planFormValidation,
	runValidationPlan,
	type ValidationStep,
} from '../engine/value-validation.js';
import { createDebounceScope } from '../lib/debounce.js';
import { loggableError, logger } from '../lib/logger.js';
import type { DependencyIndex } from '../schemas/validation/dependencies.js';
import type { AsyncAnswerCache } from '../schemas/validation/types.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import { arrayIn, type Finding, type State } from './container-state.js';
import { anchorOf, resolveAnchor } from './row-ids.js';
import { freshnessOf } from './run-freshness.js';
import { createRunTracker, type RunTracker, type ValidationRun } from './stale-results.js';
import { entries, markAt, selfAt, setSelfAt, setSelfEach } from './state-tree.js';
import type { SubmissionRecord } from './submission.js';
import type { BoundValueSchemas, FormValidateResult } from './types.js';
import { findingsOf, reuseFinding } from './validation-findings.js';
import { isWithin, toPlain } from './value-tree.js';

export type Outcome = FormValidateResult['outcome'];

/** The reason a runtime gives when it aborts the checks of a container as it unmounts, so they end at once and are not run again. */
const UNMOUNTED = 'unmounted';

/** How one check runs. */
export interface ValidationMode {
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

/** What a check reads of the form it validates, and what it writes there. */
export interface ValidatedForm {
	readonly steps: readonly ValidationStep[];
	readonly registry: ValidationRegistry;
	/** The derivations the elements bind props to, whose answers a field is judged by. */
	readonly bound?: BoundValueSchemas;
	/** The state now; a check reads it when it starts and again when its rules have answered. */
	state(): State;
	dependencyIndex(): DependencyIndex;
	/** The paths that show an error now. */
	errorPaths(): readonly string[];
	/** What a check of `names` waits for before it reads the values, or `undefined` to read them at once. */
	settleDefaults(
		names: readonly string[] | undefined,
		exact: boolean,
		signal?: AbortSignal,
	): Promise<unknown> | undefined;
	/** The only things a check writes: the marks of the paths it is running for, then what it found. */
	commit(change: Partial<Pick<State, 'validating' | 'validation' | 'validated' | 'failed'>>): void;
	/** Makes every commit of `work` one notification. */
	batch<T>(work: () => T): T;
}

/** Runs the checks of a form. */
export interface Validator {
	/** Validates `names`, the whole form when omitted and nothing when empty. */
	run(names: readonly string[] | undefined, mode: ValidationMode): Promise<Outcome>;
	/** Starts a recorded check nobody awaits, which logs a rule that could not run and never rejects for it. */
	check(names: readonly string[], exact?: boolean): void;
	/** Checks `paths` again, as the form does on its own for a field whose bound options changed. */
	recheck(paths: readonly string[]): Promise<unknown>;
	/** Drops the result of every recorded check in flight, and aborts its signal. */
	reset(): void;
	/** Aborts every check in flight, silent ones too, as a runtime does when it unmounts. */
	unmount(): void;
	/** How many resets there have been. */
	epoch(): number;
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
		rootOf: (record: boolean): AbortSignal => (record ? recorded : silent).signal,
		/** Takes `paths` over from the checks in flight that have them, for one check. */
		claim(paths: readonly string[]) {
			const own = new Map<string, AbortController>();
			for (const path of paths) {
				fieldChecks.get(path)?.abort();
				const controller = new AbortController();
				fieldChecks.set(path, controller);
				own.set(path, controller);
			}
			return {
				signalOf: (path: string): AbortSignal | undefined => own.get(path)?.signal,
				/** Lets go of the signals no newer check has taken over, once nothing of this check waits. */
				release(): void {
					for (const [path, controller] of own) {
						if (fieldChecks.get(path) === controller) fieldChecks.delete(path);
					}
				},
			};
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
 * Registers a recorded check of `planned` and marks those paths pending.
 *
 * @returns The run, and what ends it: the marks no later check has taken over are released in the commit of `extra`.
 */
function startRecorded(
	form: ValidatedForm,
	tracker: RunTracker,
	start: State,
	planned: readonly string[],
	names: readonly string[] | undefined,
	mode: ValidationMode,
) {
	const run: ValidationRun = tracker.start(
		names?.map((name) => anchorOf(start.ids, name)),
		mode.exact === true,
		mode.signal,
	);
	const marked = (paths: readonly string[], mark: true | undefined) =>
		setSelfEach(
			form.state().validating,
			paths.map((path) => [path, mark] as const),
			arrayIn(form.state().values),
		);
	form.commit({ validating: marked(planned, true) });
	return {
		run,
		finish(extra: Parameters<ValidatedForm['commit']>[0] = {}): void {
			const resolveNow = (anchor: Parameters<typeof resolveAnchor>[0]) => resolveAnchor(anchor, form.state().ids);
			const released = planned.flatMap((path) => {
				const current = resolveNow(anchorOf(start.ids, path));
				return current !== undefined && !tracker.superseded(run, current, resolveNow) ? [current] : [];
			});
			const validating = marked(released, undefined);
			tracker.finish(run);
			form.commit({ ...extra, validating });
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
 * meanwhile. A check whose signal aborts ends at once: it releases its `validating` marks, records nothing, whatever its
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
	const tracker = createRunTracker();
	const signals = createCheckSignals();
	const debounceScope = createDebounceScope();
	/** Replaced by a reset, not emptied: a check still in flight then writes into the one it started with. */
	let answerCache: AsyncAnswerCache = new Map();

	/**
	 * What a check waits for until the derived defaults it needs are in, resolving whether it may go on: no reset, abort
	 * or unmount came meanwhile. `undefined` when there is nothing to wait for, so the values are read at the call.
	 */
	function waitForDefaults(
		names: readonly string[] | undefined,
		mode: ValidationMode,
		root: AbortSignal,
	): Promise<boolean> | undefined {
		const waiting = () => form.settleDefaults(names, mode.exact === true, mode.signal);
		const first = waiting();
		if (!first) return undefined;
		const { generation } = form.state();
		return (async () => {
			for (let settling: Promise<unknown> | undefined = first; settling; settling = waiting()) {
				const settled = await settling.then(
					() => true,
					() => false,
				);
				if (!settled || form.state().generation !== generation) return false;
			}
			return root.reason !== UNMOUNTED;
		})();
	}

	async function run(names: readonly string[] | undefined, mode: ValidationMode): Promise<Outcome> {
		if (names?.length === 0) return 'passed';
		const root = signals.rootOf(mode.record);
		const waiting = mode.settle ? waitForDefaults(names, mode, root) : undefined;
		if (waiting && !(await waiting)) return 'overtaken';
		const start = form.state();
		const startIndex = mode.record ? form.dependencyIndex() : undefined;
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
		const own = mode.record ? signals.claim(planned) : undefined;
		const recorded = mode.record ? startRecorded(form, tracker, start, planned, names, mode) : undefined;
		let outcome: Awaited<ReturnType<typeof runValidationPlan>> | undefined;
		try {
			outcome = await unlessAborted(
				runValidationPlan(plan, {
					registry: form.registry,
					debounceScope: mode.record ? debounceScope : createDebounceScope(),
					answerCache,
					bound: lists.judged,
					signal: checkSignal,
					signalFor: (path) => {
						const field = own?.signalOf(path);
						return field ? () => AbortSignal.any([checkSignal(), field]) : checkSignal;
					},
				}),
				mode.signal,
			);
		} catch (error) {
			recorded?.finish();
			throw error;
		} finally {
			own?.release();
		}
		if (!outcome || mode.signal?.aborted || root.reason === UNMOUNTED) {
			recorded?.finish();
			return 'overtaken';
		}
		const inScope = (path: string): boolean =>
			!names || (mode.exact ? names.includes(path) : names.some((name) => isWithin(path, name)));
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

		if (!recorded || !startIndex) {
			if (failure && mode.reject) throw failure;
			const answeredByServer = entries(start.server).some(
				([path]) => inScope(path) && !isPathExcluded(start.excluded, path),
			);
			return !blocking && !answeredByServer && unchecked.size === 0 ? 'passed' : 'invalid';
		}
		if (tracker.outdated(recorded.run)) {
			recorded.finish();
			return 'overtaken';
		}

		const freshness = freshnessOf({
			start,
			startIndex,
			run: recorded.run,
			tracker,
			names,
			listMoved: lists.moved,
			state: form.state,
		});
		const { now } = freshness;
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
		const overtaken = unchecked.size > 0 || freshness.overtaken(decided, inScope);
		if (mode.retry && overtaken) {
			return form.batch(() => {
				const again = names?.map((name) => now(name));
				recorded.finish();
				if (again?.some((name) => name === undefined)) return Promise.resolve('overtaken');
				return run(again as string[] | undefined, { ...mode, retry: false });
			});
		}

		const before = form.state().validation;
		const findings: Array<[string, Finding | undefined]> = [];
		const checked: Array<[string, true]> = [];
		for (const { path, current } of decided) {
			if (current === undefined || isPathExcluded(form.state().excluded, current)) continue;
			if (unchecked.has(path) || notRead.has(path) || freshness.stale(path, current)) continue;
			findings.push([current, reuseFinding(selfAt(before, current), found[path])]);
			if (plannedSet.has(path)) checked.push([current, true]);
		}
		const isArrayNow = arrayIn(form.state().values);
		const validation = setSelfEach(before, findings, isArrayNow);
		const validated = setSelfEach(form.state().validated, checked, isArrayNow);
		let { failed } = form.state();
		if (mode.markFailed) {
			failed = names
				? names.reduce((tree, name) => {
						const current = now(name);
						return current === undefined ? tree : markAt(tree, current, isArrayNow);
					}, failed)
				: setSelfAt(failed, '', true, isArrayNow);
		}
		recorded.finish({ validation, validated, failed });
		const relisted = decided.flatMap(({ path, current }) =>
			current !== undefined && lists.moved(path, current) ? [current] : [],
		);
		recheck(relisted).catch(() => logger.error('Checking a field again after its options changed failed.'));
		if (overtaken) return 'overtaken';
		if (failure && mode.reject) throw failure;
		const scopeNow = names?.flatMap((name) => now(name) ?? []);
		const stillInScope = (path: string): boolean =>
			!scopeNow || (mode.exact ? scopeNow.includes(path) : scopeNow.some((name) => isWithin(path, name)));
		const passed = !blocking && !form.errorPaths().some(stillInScope);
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
			paths.filter((path) => !selfAt(form.state().validating, path)),
			{ record: true, markFailed: false, reject: true },
		);
	}

	return {
		run,
		recheck,
		check(names, exact) {
			run(names, { record: true, markFailed: false, exact }).catch((error: unknown) => {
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
