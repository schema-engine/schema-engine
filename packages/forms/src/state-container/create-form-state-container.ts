import { isPathExcluded } from '../engine/value-validation.js';
import { tellListeners } from '../lib/tell-listeners.js';
import { buildSubmissionShape } from '../lib/submission-shape.js';
import { createDeclaredPaths, createDependencyIndexCache, createParticipationResolver } from './config-view.js';
import { arrayIn, readAt, type State } from './container-state.js';
import { dirtyTree } from './dirty.js';
import { createFieldArrays } from './field-array-commands.js';
import { createFieldVisits, type FieldVisit } from './field-visits.js';
import { readHydration, readOwned } from './hydration.js';
import { syncIds } from './row-ids.js';
import { assertFieldPath, assertWritable, refusedOnWrite } from './row-paths.js';
import { readServerErrors, serverTree } from './server-answers.js';
import { createSnapshotView } from './snapshot-view.js';
import {
	branchChange,
	freshRow,
	isListPath,
	pruneNative,
	pruneServer,
	rowOrder,
	rowsAt,
	rowsChange,
	withFact,
	type RowEntry,
	type RowOrder,
} from './state-changes.js';
import { clearAt, hasMarkAround, markAt, stable, type Tree } from './state-tree.js';
import { refusedKeys, submittedValues, type SubmissionRecord } from './submission.js';
import type {
	BoundValueSchemas,
	FormStateContainer,
	FormStateContainerOptions,
	FormStateErrorsInput,
	FormStateSnapshot,
	FormSubmitOptions,
	FormSubmitResult,
	FormValidateResult,
	FormValueRefusal,
	NativeValidity,
} from './types.js';
import { createValidator, EXPLICIT } from './validation-run.js';
import { createValidationTriggers, wasChecked, type ChangedPath } from './validation-triggers.js';
import { isWithin, toInternalRecord, toPlain, type NullMap } from './value-tree.js';

const NO_PAYLOAD: Readonly<Record<string, unknown>> = Object.freeze({});

/** What the container holds of the fields once nothing happened to them yet: at the start and after a reset. */
const UNVISITED = {
	validation: undefined,
	server: undefined,
	native: undefined,
	touched: undefined,
	failed: undefined,
	validated: undefined,
	validating: undefined,
} satisfies Partial<State>;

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
	/** The visit that is open, which the container that replaces this one continues. */
	visit(): FieldVisit | undefined;
	/**
	 * Starts the form over from `start`, as if the container was made with it, and lets go of the hooks of {@link bind}.
	 *
	 * @remarks For a form nobody has used yet: what it held is gone, and nothing is checked or published as a field event.
	 */
	restart(start: ContainerStart): void;
}

/**
 * Creates the engine's reference {@link FormStateContainer}: framework-free, with the engine's validation.
 *
 * @remarks
 * Values live in null-prototype maps and come out of the snapshot as frozen plain records; both views
 * share structure, so a branch no command touched keeps its reference. Validation goes through
 * `planFormValidation` and `runValidationPlan`; see `validation-run.ts`.
 *
 * Errors, native facts, touched marks and checks are trees with a slot per node, in the shape of the
 * values. A row operation is one splice, applied to the values and to every tree in the same commit, so
 * state cannot fall out of step with its rows. A validation result that arrives late finds its fields by
 * row id, not by index, and is applied only while the scope it covered is current.
 *
 * This module holds the state and its commands. The rest is apart: what a subscriber sees (`snapshot-view.ts`), what a
 * write changes (`state-changes.ts`), a check (`validation-run.ts`), which paths a change checks
 * (`validation-triggers.ts`), field visits (`field-visits.ts`) and a server's answer (`server-answers.ts`).
 */
export function createFormStateContainer(options: FormStateContainerOptions): FormStateContainer {
	return createRuntimeContainer(options).container;
}

/** The container of a runtime, whose checks give up what they wait for when the signal of the command that asked aborts. */
export interface RuntimeContainer extends FormStateContainer {
	write: NonNullable<FormStateContainer['write']>;
	validate(paths?: readonly string[], signal?: AbortSignal): Promise<FormValidateResult>;
	submit(options?: FormSubmitOptions, signal?: AbortSignal): Promise<FormSubmitResult>;
}

/** What a runtime builds its container from: the public options and the `owned` list of a stored record. */
export interface RuntimeContainerOptions extends FormStateContainerOptions, ContainerStart {}

/** What a container starts from, besides its defaults. */
export interface ContainerStart extends Pick<FormStateContainerOptions, 'snapshot'> {
	/**
	 * The fields with a bound default that start as the user's, as the `owned` of a snapshot lists them.
	 *
	 * @remarks Not an option of {@link createFormStateContainer}, which has no bound defaults to filter it by: the runtime
	 * checks it and passes it only when its form has them. A snapshot with its own `owned` wins.
	 */
	readonly owned?: readonly string[];
	/** The visit the form starts in, which the form it replaces had open. */
	readonly visit?: FieldVisit;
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
	const elements = config.steps.flatMap((step) => step.elements);
	const listeners = new Set<() => void>();
	let rowCounter = 0;
	const adoptedIds = new Set<string>();
	const mintId = (): string => {
		let id = `row-${++rowCounter}`;
		while (adoptedIds.has(id)) id = `row-${++rowCounter}`;
		return id;
	};

	const participationOf = createParticipationResolver(config.steps);
	const submissionShape = buildSubmissionShape(config.steps);
	const initialDefaults = toInternalRecord(options.defaults ?? {});
	/** The state a form starts in: what `start` holds, nothing visited and nothing checked. */
	const startState = (start: ContainerStart, generation: number): State => {
		const hydrated = start.snapshot === undefined ? undefined : readHydration(start.snapshot);
		for (const id of hydrated?.taken ?? []) adoptedIds.add(id);
		const values = hydrated?.values ?? initialDefaults;
		const participation = participationOf(values);
		return {
			values,
			defaults: initialDefaults,
			...UNVISITED,
			dirty: hydrated ? dirtyTree(values, initialDefaults) : undefined,
			ids: hydrated ? hydrated.ids : syncIds(undefined, values, mintId),
			participation,
			excluded: participation.excluded,
			generation,
			owned: hydrated?.owned ?? start.owned,
		};
	};
	let state = startState(options, 0);

	const view = createSnapshotView();
	let snapshot = view.snapshot(state);
	let serverSnapshot = snapshot;
	const declaredPaths = createDeclaredPaths(elements);
	const indexFor = createDependencyIndexCache(elements, registry, view.rowIds);
	const dependencyIndex = () => indexFor(state);

	let batchDepth = 0;
	let notifyAfterBatch = false;
	let defaultHooks: ContainerDefaultHooks | undefined;

	const visits = createFieldVisits({
		values: () => state.values,
		touch(path) {
			batch(() => {
				commit({ touched: markAt(state.touched, path, arrayIn(state.values)) });
				triggers.afterChange(state.values, [{ path }], { change: false, blur: true });
			});
		},
	});

	visits.resume(options.visit);

	const validator = createValidator({
		steps: config.steps,
		registry,
		bound,
		state: () => state,
		dependencyIndex,
		errorPaths: () => Object.keys(view.errors(state)),
		settleDefaults: (names, exact, signal) => defaultHooks?.settle(names, exact, signal),
		commit,
		batch,
	});

	const triggers = createValidationTriggers({
		config,
		state: () => state,
		dependencyIndex,
		check: validator.check,
	});

	function notify(): void {
		visits.deliver(() => tellListeners(listeners, undefined, 'A subscriber of the form state container failed.'));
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
					validation: dropped.reduce((tree, path) => clearAt(tree, path), next.validation),
					validating: dropped.reduce((tree, path) => clearAt(tree, path), next.validating),
				};
			}
		}
		state = next;
		const nextSnapshot = view.snapshot(next);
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
		if (reeligible.length > 0) validator.check(reeligible);
	}

	function setValue(path: string, value: unknown): void {
		assertWritable('setValue', path, state.values);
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
			if (previousValues) triggers.afterChange(previousValues, [{ path }]);
		});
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
		const change = branchChange(state, path, value, mintId);
		if (!change) return undefined;
		commit({ ...change, ...(defaults ? { defaults } : takenOver(previousValues, change.values)) });
		visits.dropMissingRows();
		return previousValues;
	}

	const fresh = (value: unknown): RowEntry => freshRow(value, mintId);

	const fieldArray = createFieldArrays({
		rows: (path) => rowsAt(state, path, mintId),
		fresh,
		commit(path, rows) {
			const previousValues = state.values;
			const change = rowsChange(state, path, rows, mintId);
			batch(() => {
				commit({ ...takenOver(previousValues, change.values), ...change });
				triggers.afterChange(previousValues, [{ path, exact: true }]);
				visits.followRows(path, rowOrder(rows));
			});
		},
	});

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
			const again = changed.filter((path) => wasChecked(state, path));
			if (again.length > 0) validator.check(again);
		});
	}

	let latestSubmission: SubmissionRecord | undefined;

	/** Applies the server's answer to the submission `record`, if it is still the latest. */
	function setServerErrors(record: SubmissionRecord, errors: FormStateErrorsInput): void {
		const given = readServerErrors(record, errors, declaredPaths);
		if (record !== latestSubmission) return;
		commit({ server: serverTree(record, given, state, dependencyIndex()) });
	}

	/** What a submission is about: the values, rows and exclusions held now. */
	const captureSubmission = (): SubmissionRecord => ({
		values: state.values,
		ids: state.ids,
		excluded: state.excluded,
		payload: config.payload ?? NO_PAYLOAD,
		shape: submissionShape,
		epoch: validator.epoch(),
	});

	const validate = async (
		paths: readonly string[] | undefined,
		signal?: AbortSignal,
	): Promise<FormValidateResult> => ({
		outcome: await validator.run(paths, { ...EXPLICIT, signal }),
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
			return validator.run(undefined, { ...EXPLICIT, retry: values === undefined, submission: record, signal });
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
		subscribeFieldEvents: visits.subscribe,
		setValue,
		setValues,
		write(items) {
			const previousValues = state.values;
			let draft = state;
			let change: Partial<State> = {};
			const changed: ChangedPath[] = [];
			const replaced: { readonly path: string; readonly order: RowOrder }[] = [];
			const said = new Map<string, boolean>();
			for (const { path, value, owned } of items) {
				assertWritable('write', path, draft.values);
				if (owned !== undefined) said.set(path, owned);
				const rows = Array.isArray(value) && isListPath(submissionShape, path) ? value.map(fresh) : undefined;
				const next = rows ? rowsChange(draft, path, rows, mintId) : branchChange(draft, path, value, mintId);
				if (!next) continue;
				draft = { ...draft, ...next };
				change = { ...change, ...next };
				changed.push({ path, exact: rows !== undefined });
				if (rows) replaced.push({ path, order: rowOrder(rows) });
			}
			batch(() => {
				commit({ ...change, ...takenOver(previousValues, draft.values, said) });
				visits.dropMissingRows();
				if (draft.values !== previousValues) triggers.afterChange(previousValues, changed);
				for (const { path, order } of replaced) visits.followRows(path, order);
			});
		},
		focus: visits.focus,
		blur: visits.blur,
		getFocusedPath: visits.focusedPath,
		reportNative,
		reset(values, resetOptions) {
			const defaults = values ? toInternalRecord(values) : state.defaults;
			const owned = readOwned(resetOptions?.owned);
			validator.reset();
			latestSubmission = undefined;
			const kept = defaultHooks?.reset(values, owned);
			batch(() => {
				commit({
					values: defaults,
					defaults,
					...UNVISITED,
					ids: syncIds(undefined, defaults, mintId),
					generation: state.generation + 1,
					owned: kept,
				});
				visits.dropMissingRows();
				visits.rebase();
			});
		},
		validate,
		checkValidity: async (paths) => (await validator.run(paths, { reject: true, settle: true })) === 'passed',
		submit,
		fieldArray,
	};
	const internals: ContainerInternals = {
		recheck: validator.recheck,
		abortChecks: validator.unmount,
		bind(hooks) {
			defaultHooks = hooks;
			hooks.follow();
			serverSnapshot = snapshot;
		},
		state: () => state,
		write,
		moved(path, previousValues) {
			visits.rebase(path);
			const names = triggers.dependentsOfChange(previousValues);
			if (wasChecked(state, path)) names.push(path);
			if (names.length > 0) validator.check(names);
		},
		commit,
		batch,
		visit: visits.visit,
		restart(start) {
			defaultHooks = undefined;
			validator.reset();
			latestSubmission = undefined;
			visits.resume(start.visit);
			apply(startState(start, state.generation));
			serverSnapshot = snapshot;
		},
	};
	return { container, internals };
}
