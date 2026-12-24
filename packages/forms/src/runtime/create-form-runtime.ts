import { ActionDispatcher } from '@schema-engine/actions';
import type { ActionDispatchInput, TriggerItem } from '@schema-engine/actions';
import type { FormActionTrigger } from '../actions/index.js';
import { buildFormActionContext, collectStepActions } from '../engine/form-action-context.js';
import {
	activeStepIds,
	deriveStepStates,
	moveProgress,
	startProgress,
	stepAfter,
	stepBefore,
	stepsWithErrors,
	type FormStepState,
	type StepProgress,
} from '../engine/step-machine.js';
import { runSubmissionLifecycle, type FormActionConfig, type SubmissionActionResult } from './submission-lifecycle.js';
import { collectStepFieldPaths } from '../engine/value-validation.js';
import { loggableError, logger } from '../lib/logger.js';
import { tellListeners } from '../lib/tell-listeners.js';
import { issuePath } from '../engine/submission-schema.js';
import { matchesFields } from '../lib/field-pattern.js';
import { carryValues, checkStartValues, collectStartValues } from './start-values.js';
import { carryVisit } from './carry-visit.js';
import { getValueAtPath } from '../lib/path-values.js';
import { carryHydration, readOwned } from '../state-container/hydration.js';
import {
	getDerivationConfigs,
	getNormalizedFormValues,
	getUnverifiedDerivations,
} from '../lib/normalized-form-config.js';
import type { FormDerivationInput } from '../derivations/reference.js';
import { supportOf } from '../derivations/support.js';
import { isOnePage } from '../lib/form-view.js';
import { omitSensitive } from '../lib/omit-sensitive.js';
import { validateOnce } from '../lib/validate-once.js';
import { buildSubmissionShape } from '../lib/submission-shape.js';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { type ContainerStart, createRuntimeContainer } from '../state-container/create-form-state-container.js';
import type { FieldVisit } from '../state-container/field-visits.js';
import { changedPaths } from '../state-container/value-tree.js';
import {
	FORM_ROOT,
	type FormFieldEvent,
	type FormStateSnapshot,
	type FormSubmissionIssue,
	type FormSubmitResult,
	type FormValidateResult,
} from '../state-container/types.js';
import type { BuilderActionBaseContext } from '../types/index.js';
import {
	isSubmissionBusy,
	type CreateFormRuntimeOptions,
	type FormRuntime,
	type FormRuntimeConfig,
	type FormRuntimeSnapshot,
	type FormSubmissionState,
	type FormValues,
	type NavigationOutcome,
	type SubmitOutcome,
} from './types.js';

const NO_FAILURES: readonly FormSubmissionIssue[] = Object.freeze([]);
const IDLE: FormSubmissionState = Object.freeze({ status: 'idle', failures: NO_FAILURES, submitCount: 0 });

/** A submission failure, in the shape of an issue so the form's one formatter words it. */
function submissionIssue(
	type: string,
	{ actionId, path, message }: { actionId?: string; path?: string; message?: string } = {},
): FormSubmissionIssue {
	return {
		type,
		source: 'submission',
		...(actionId === undefined && path === undefined
			? {}
			: { params: { ...(actionId === undefined ? {} : { actionId }), ...(path === undefined ? {} : { path }) } }),
		...(message ? { message } : {}),
	};
}

/** What parsing the submitted values with a schema gave: the values, or the issues that say where they are wrong. */
type Parsed<TValues> =
	| { readonly ok: true; readonly values: TValues }
	| { readonly ok: false; readonly issues: readonly StandardSchemaV1.Issue[] };

/** What checking a submission gave: the values the callbacks receive, and the values the form declares. */
type Checked<TValues> =
	| { readonly ok: true; readonly declared: FormValues; readonly values: TValues }
	| Extract<Parsed<unknown>, { readonly ok: false }>;

async function parseValues(schema: StandardSchemaV1, values: unknown): Promise<Parsed<unknown>> {
	const result = await validateOnce(schema, values);
	return result.issues === undefined ? { ok: true, values: result.value } : { ok: false, issues: result.issues };
}

/**
 * The `navigate` a runtime has when none is given: loads the page, where there is one.
 *
 * @remarks `globalThis.location` is undefined on a server, where a submission has nowhere to go. A renderer that takes its own `navigate` falls back to this one.
 */
export function defaultNavigate(url: string): void {
	if (typeof globalThis.location !== 'undefined') globalThis.location.assign(url);
}

function isGroup<TEntry>(entry: TEntry | readonly TEntry[]): entry is readonly TEntry[] {
	return Array.isArray(entry);
}

/**
 * The entries of `actions` that still hold an action in `owed`, groups keeping only those members and their shape.
 *
 * @remarks
 * Actions are told apart by identity and never by `id`, which a config does not keep unique.
 */
function keepActions<TEntry extends object>(
	actions: ReadonlyArray<TEntry | readonly TEntry[]>,
	owed: ReadonlySet<object>,
): Array<TEntry | readonly TEntry[]> {
	return actions.flatMap<TEntry | readonly TEntry[]>((entry) => {
		if (!isGroup(entry)) return owed.has(entry) ? [entry] : [];
		const members = entry.filter((member) => owed.has(member));
		return members.length > 0 ? [members] : [];
	});
}

/**
 * The actions of `dispatched` that `results` report at their `sequenceIndex` and `groupIndex`.
 *
 * @remarks
 * The positions are those of the sequence the dispatch was given, which a retry that kept only some entries shortens, so
 * they are turned into the actions themselves before the next dispatch.
 */
function actionsAt<TEntry extends object>(
	dispatched: ReadonlyArray<TEntry | readonly TEntry[]>,
	results: ReadonlyArray<{ sequenceIndex?: number; groupIndex?: number }>,
): Set<object> {
	const found = new Set<object>();
	for (const { sequenceIndex, groupIndex } of results) {
		const entry = sequenceIndex === undefined ? undefined : dispatched[sequenceIndex];
		const action = isGroup(entry) ? (groupIndex === undefined ? undefined : entry[groupIndex]) : entry;
		if (action) found.add(action);
	}
	return found;
}

const errorMessage = (error: unknown): string | undefined => (error instanceof Error ? error.message : undefined);

type Verdict = FormValidateResult['outcome'] | 'failed';

/**
 * What the check of a commit could say of the value it carries: `'unknown'` when the check could not run, or when the field held another value by then.
 *
 * @remarks `field.valid` is `false` for it, since nothing says the value passed, and no `validity` of `'valid'` or `'invalid'` runs for it, since nothing says it failed either.
 */
type CommitVerdict = 'valid' | 'invalid' | 'unknown';

/** Whether the `validity` option of a `field_commit` item lets a commit with this verdict through. */
function answersValidity(validity: unknown, verdict: CommitVerdict): boolean {
	return validity === 'valid' || validity === 'invalid' ? validity === verdict : true;
}

/** What a trigger adds to the action context: `changed` for `form_change`, `invalid` for the two invalid triggers, `field` for the two field triggers. */
type TriggerDetail = Pick<BuilderActionBaseContext, 'changed' | 'invalid' | 'field'>;

/** A command in flight, which a reset or an unmount revokes by replacing it. */
interface Operation {
	readonly kind: 'navigation' | 'submission';
	/** Aborted when the command is cancelled or revoked, which gives up what its checks wait for. */
	readonly controller: AbortController;
	/** Whether its submission started its actions, after which it cannot be given up. */
	committed: boolean;
}

/** Where `previous` was, over `steps`: its current step and the visited and complete steps that still exist, or `undefined` when its current step is gone. */
function carryProgress(
	{ current, steps: before }: FormRuntimeSnapshot,
	steps: readonly { readonly id: string }[],
): StepProgress | undefined {
	const ids = new Set(steps.map(({ id }) => id));
	if (!ids.has(current)) return undefined;
	const still = (flag: 'visited' | 'complete') =>
		before.filter((step) => step[flag] && ids.has(step.id)).map(({ id }) => id);
	return { current, visited: still('visited'), complete: still('complete') };
}

/**
 * How to read the visit a runtime's form has open, by the runtime.
 *
 * @remarks Only a runtime that replaces another reads it, so it is no part of the public container.
 */
const openVisits = new WeakMap<FormRuntime, () => FieldVisit | undefined>();

/** What a runtime reads of the one it replaces. */
interface Replaced {
	readonly from: FormRuntime;
	readonly config: FormRuntime['config'];
	readonly snapshot: FormStateSnapshot;
	readonly runtime: FormRuntimeSnapshot;
	readonly visit: FieldVisit | undefined;
}

const readReplaced = (from: FormRuntime): Replaced => ({
	from,
	config: from.config,
	snapshot: from.container.getSnapshot(),
	runtime: from.getSnapshot(),
	visit: openVisits.get(from)?.(),
});

const sameSteps = (a: readonly FormStepState[], b: readonly FormStepState[]): boolean =>
	a.length === b.length &&
	a.every(
		(step, index) =>
			step.id === b[index]?.id &&
			step.skipped === b[index].skipped &&
			step.visited === b[index].visited &&
			step.complete === b[index].complete &&
			step.invalid === b[index].invalid,
	);

/**
 * Creates the lifecycle of one rendered form: its container, its submission, its wizard steps and every action dispatch.
 *
 * @remarks
 * One runtime serves every renderer, so none keeps a copy of the lifecycle. The container owns values, field
 * state, validation, participation (a skipped step's fields take no part) and `reset()`; the runtime owns what
 * is around it, and the renderer owns the element, focus, sync and native submit.
 *
 * Every submission is parsed with the schema derived from the form (`FormEngine.submissionSchema`), and then with
 * the application's own if the form was bound to one, after `container.submit()` passes and before the submit
 * actions: a mismatch is a broken element contract, so it fails the submission with a form-level `valueMismatch`
 * issue (`params.path`) and `onSubmit` never receives the values. That check is what makes `TValues`, the type of the
 * form's config, true of what the callbacks receive. `defaults` are checked against a partial of the same schema, and
 * then again the values the form starts with, the config's own defaults merged under them: a field whose default is not
 * the value it declares, or cannot be checked, starts without it, and a warning or an error names its path, so a form
 * is never kept from rendering by what the application or the config gave it. A dropped `defaults` entry falls back to
 * the config's default, and a dropped config default to the `defaults` entry.
 *
 * The values type is read from the config's brand ({@link ValuesBrand}), so only a normalized config can name one. A config
 * that is not normalized (the second signature) has none, its callbacks take {@link FormValues}, and naming a type for
 * it is a type error.
 *
 * `container.reset()` is the only reset. The snapshot's `generation` goes up with it, and the runtime then
 * revokes the command in flight, returns the submission to idle and the steps to the first, firing no step
 * trigger, so whichever caller resets resets everything.
 *
 * One lock covers navigation and submission: a command made while another runs ends `'busy'`. A revoked
 * command checks after every await and ends `'cancelled'`, writing nothing more. The submission lifecycle is not
 * cut short by a reset: once validation passed it runs to its end, so a `reset` action on
 * `form_submit_success` does not keep `form_submit_complete` from running. An action already running for
 * `form_mount` or `form_change` is not a command and runs to its end. Step actions cannot block a move:
 * the validation of the step is the guard, and a failing step action is reported through `onActionResults`.
 */
export function createFormRuntime<
	TAction extends FormActionConfig = FormActionConfig,
	TValues extends FormValues = FormValues,
>(options: CreateFormRuntimeOptions<TAction, TValues>): FormRuntime;
export function createFormRuntime<TAction extends FormActionConfig = FormActionConfig>(
	options: Omit<CreateFormRuntimeOptions<TAction>, 'config'> & { config: FormRuntimeConfig<TAction> },
): FormRuntime;
export function createFormRuntime<TAction extends FormActionConfig, TValues extends FormValues>(
	options: Omit<CreateFormRuntimeOptions<TAction, TValues>, 'config'> & { config: FormRuntimeConfig<TAction> },
): FormRuntime {
	const { engine, config, host, onSubmit, onChange, onAction, onActionResults, navigate = defaultNavigate } = options;
	const derivedSchema = engine.submissionSchema(config);
	const submissionShape = buildSubmissionShape(config.steps);
	const appSchema = getNormalizedFormValues(config);
	const given = options.defaults;
	const defaults = collectStartValues(engine, config, given);
	const owned = readOwned(options.owned);
	const replaced = options.previous && readReplaced(options.previous);
	const derivationRegistry = engine.derivations;
	const derivationSupport = config.derivations?.length ? supportOf(derivationRegistry) : undefined;
	if (config.derivations?.length && !derivationSupport) {
		logger.warn(
			`Form '${config.id}' lists derivations, but its engine registers none, so getDerived gives undefined.`,
		);
	}
	const derivedResults =
		derivationSupport && derivationRegistry
			? derivationSupport.createStore({
					derivations: (config.derivations ?? []) as readonly FormDerivationInput[],
					registry: derivationRegistry,
					elements: { steps: config.steps, registry: engine.elements },
					fetch: engine.fetch,
					origins: engine.getDerivationOrigins?.() ?? [],
					read: () => container.getSnapshot(),
					readServer: () => container.getServerSnapshot(),
					onChange: () => publish(),
					unverified: getUnverifiedDerivations(config),
					configs: getDerivationConfigs(config),
					validate: (paths) => internals.recheck(paths),
				})
			: undefined;
	/**
	 * The store's own reader, which the checks of the state container read bound props by too.
	 *
	 * @remarks
	 * `resolveBoundProps` keeps what an element last accepted for each reader it is given, so a renderer that reads by
	 * another function could show a list the checks do not judge by.
	 */
	const getDerived = derivedResults?.get ?? (() => undefined);
	const getServerDerived = derivedResults?.getServer ?? (() => undefined);
	const retryDerived = derivedResults?.retry ?? (() => undefined);
	let operation: Operation | undefined;
	/** What the container starts from when the form replaces another, by the rule of {@link carryValues}. */
	const carryStart = ({ config: before, snapshot, visit }: Replaced): ContainerStart => {
		const values = carryValues(engine, config, defaults, { config: before, snapshot });
		return {
			snapshot: carryHydration(values, snapshot.rowIds, derivedResults && snapshot.owned),
			visit: visit && carryVisit(visit, { config: before, values: snapshot.values }, { config, values }),
		};
	};
	const { container, internals } = createRuntimeContainer(
		{
			config,
			registry: engine.validations,
			defaults,
			...(replaced
				? carryStart(replaced)
				: {
						snapshot: options.snapshot,
						owned: derivedResults && owned,
						serverErrors: options.serverErrors,
					}),
		},
		derivedResults?.valueSchema,
	);
	let configOnly: Readonly<Record<string, unknown>> | undefined;
	const bindDefaults = (previous: Replaced | undefined): void =>
		derivedResults?.bindDefaults(internals, {
			given,
			start: defaults,
			previous: previous?.snapshot.values,
			fallback: (path) => getValueAtPath((configOnly ??= checkStartValues(engine, config).values), path),
		});
	bindDefaults(replaced);
	async function reportResults(
		results: readonly SubmissionActionResult[],
		trigger: FormActionTrigger,
	): Promise<void> {
		try {
			await onActionResults?.(results, trigger);
		} catch (error) {
			logger.error('Action results callback failed:', loggableError(error));
		}
	}

	const dispatcher = new ActionDispatcher<BuilderActionBaseContext, FormActionTrigger>(engine.actions, {
		onResults: (results, trigger) => reportResults(results, trigger),
		mergeContext: (pending, next) =>
			pending.changed && next.changed
				? { ...next, changed: Array.from(new Set([...pending.changed, ...next.changed])) }
				: next,
	});
	let mountedAt = Date.now();
	const mode = config.navigation ?? 'linear';
	const firstStep = config.steps[0]?.id ?? '';
	/** Every step is on one page ({@link isOnePage}); see {@link FormRuntime.submit}. */
	const onePage = isOnePage(config.view && engine.recipes.get(config.view.$type));

	const progressFrom = (previous: Replaced | undefined): StepProgress =>
		(previous && carryProgress(previous.runtime, config.steps)) ?? startProgress(firstStep);
	let progress = progressFrom(replaced);
	/** When `progress.current` became current, for the action context's step timing. */
	let stepStartedAt = mountedAt;
	let submission: FormSubmissionState = IDLE;
	let navigating = false;
	let generation = container.getSnapshot().generation;
	let version = 0;
	/** What the first report compares the values with: those of the form it replaces, when they differ from its own. */
	const baselineFrom = (before: FormStateSnapshot['values'] | undefined): FormStateSnapshot['values'] => {
		const { values } = container.getSnapshot();
		return before && changedPaths(before, values).length > 0 ? before : values;
	};
	let changeBaseline = baselineFrom(replaced?.snapshot.values);
	let reportedValues = changeBaseline;
	let observedGeneration = generation;
	let mountState: 'pending' | 'running' | 'done' = 'pending';
	let mountRun = 0;
	let mountSignal: AbortSignal | undefined;
	let mountCut: number | undefined;
	let mountOwed: ReadonlySet<object> | undefined;
	let mounted = false;
	let lifecycleAbort = new AbortController();
	let triggerAbort = new AbortController();
	const listeners = new Set<() => void>();

	const publish = (): void => {
		version += 1;
		tellListeners(listeners, undefined, 'A subscriber of the form runtime failed.');
	};

	interface Derived {
		readonly values: FormStateSnapshot['values'];
		readonly errors: FormStateSnapshot['errors'];
		readonly participation: FormStateSnapshot['participation'];
		readonly skipped: readonly string[];
		readonly invalid: readonly string[];
	}
	let derivedFor: Derived | undefined;
	function derive(snapshot: FormStateSnapshot): Derived {
		if (
			derivedFor?.values === snapshot.values &&
			derivedFor.errors === snapshot.errors &&
			derivedFor.participation === snapshot.participation
		) {
			return derivedFor;
		}
		const { values, errors, participation } = snapshot;
		derivedFor = {
			values,
			errors,
			participation,
			skipped: participation.skippedSteps,
			invalid: stepsWithErrors(config.steps, { ...values }, errors),
		};
		return derivedFor;
	}

	const statesFor = (derived: Derived): FormStepState[] => deriveStepStates(config.steps, progress, derived, mode);
	const currentStates = (): FormStepState[] => statesFor(derive(container.getSnapshot()));

	let cached:
		{ readonly version: number; readonly derived: Derived; readonly snapshot: FormRuntimeSnapshot } | undefined;
	function getSnapshot(): FormRuntimeSnapshot {
		const derived = derive(container.getSnapshot());
		if (cached?.version === version && cached.derived === derived) return cached.snapshot;
		const list = statesFor(derived);
		const before = cached?.snapshot;
		const snapshot: FormRuntimeSnapshot =
			before &&
			before.submission === submission &&
			before.current === progress.current &&
			before.navigating === navigating &&
			sameSteps(before.steps, list)
				? before
				: {
						submission,
						current: progress.current,
						navigating,
						steps: before && sameSteps(before.steps, list) ? before.steps : list,
					};
		cached = { version, derived, snapshot };
		return snapshot;
	}

	const startSnapshot = (): FormRuntimeSnapshot =>
		Object.freeze({
			submission: IDLE,
			current: firstStep,
			navigating: false,
			steps: Object.freeze(
				deriveStepStates(
					config.steps,
					startProgress(firstStep),
					{ skipped: container.getServerSnapshot().participation.skippedSteps, invalid: [] },
					mode,
				),
			),
		});

	let serverSnapshot = startSnapshot();

	const live = (op: Operation): boolean => operation === op;

	function begin(kind: Operation['kind']): Operation | undefined {
		if (operation) return undefined;
		const started: Operation = { kind, controller: new AbortController(), committed: false };
		operation = started;
		if (kind === 'navigation') navigating = true;
		publish();
		return live(started) ? started : undefined;
	}

	function end(op: Operation): void {
		if (operation === op) {
			operation = undefined;
			navigating = false;
			publish();
		}
		reconcile();
	}

	function revoke(): void {
		operation?.controller.abort();
		operation = undefined;
		navigating = false;
		if (isSubmissionBusy(submission.status)) submission = { ...submission, status: 'idle', failures: NO_FAILURES };
	}

	/**
	 * Gives up `own`, which ends `'cancelled'`, unless it ended or its submission started its actions.
	 *
	 * @remarks What it already did stays done, such as a published step change or the errors it recorded.
	 * @returns Whether it gave the command up.
	 */
	function cancel(own: Operation): boolean {
		if (operation !== own || own.committed) return false;
		revoke();
		publish();
		return true;
	}

	function setSubmission(next: FormSubmissionState): void {
		submission = next;
		publish();
	}

	/** Replaces `progress` without publishing, restarting the step's clock when `current` changes. */
	const replaceProgress = (next: StepProgress): void => {
		if (next.current !== progress.current) stepStartedAt = Date.now();
		progress = next;
	};

	const setProgress = (next: StepProgress): void => {
		if (next === progress) return;
		replaceProgress(next);
		publish();
	};

	const stepById = (id: string) => config.steps.find((step) => step.id === id);

	function stepPaths(id: string): string[] {
		const step = stepById(id);
		return step ? collectStepFieldPaths(step, { ...container.getSnapshot().values }) : [];
	}

	/**
	 * The id of the step that was current when the visit in progress began.
	 *
	 * @remarks
	 * A field trigger answers for the step of the visit, not the current one: a field that a step change unmounts leaves its visit
	 * after the change, when the next step is current already, and a path two steps hold belongs to the step the user was in. The
	 * container has one visit at a time and delivers its events in order, so the `focus` that opens a visit is the last one heard
	 * when the visit's `commit` arrives.
	 */
	let visitStep: string | undefined;

	function errorPaths(id: string): string[] {
		const { errors } = container.getSnapshot();
		return stepPaths(id).filter((path) => Object.hasOwn(errors, path));
	}

	/**
	 * The actions a trigger runs for the step `stepId`: the form's, then that step's.
	 *
	 * @remarks On one page every active step is shown, so `stepId` is ignored and every active step's actions follow the form's.
	 */
	function actionsFor(stepId: string) {
		if (!onePage) return collectStepActions(config, stepId);
		const active = activeStepIds(currentStates());
		const steps = config.steps.filter(({ id }) => active.includes(id)).flatMap((step) => step.actions ?? []);
		return [...(config.actions ?? []), ...steps];
	}

	function buildContext(values?: FormValues, detail: TriggerDetail = {}): BuilderActionBaseContext {
		const snapshot = container.getSnapshot();
		const active = activeStepIds(currentStates());
		return buildFormActionContext({
			detail,
			config,
			values: { ...(values ?? snapshot.values) },
			omitSensitive: (input) => omitSensitive(submissionShape, input) as Record<string, unknown>,
			formState: {
				isValid: snapshot.isValid,
				errors: snapshot.errors,
				touched: snapshot.touched,
				dirty: snapshot.dirty,
				submitCount: submission.submitCount,
			},
			step: {
				id: progress.current,
				position: Math.max(active.indexOf(progress.current), 0),
				total: active.length,
				startedAt: stepStartedAt,
			},
			mountedAt,
			form,
			fetch: engine.fetch,
		});
	}

	const form: BuilderActionBaseContext['form'] = {
		reset: () => container.reset(),
		setValue: (name, value) => container.setValue(name, value),
		getValue: (name) => container.getValue(name),
		getDerived,
		retryDerived,
		validate: () => {
			host.sync?.();
			return container.validate();
		},
		checkValidity: () => {
			host.sync?.();
			return container.checkValidity();
		},
	};

	type DispatchedActions = ActionDispatchInput<TAction, BuilderActionBaseContext, FormActionTrigger>['actions'];
	type OnDispatched = (results: readonly SubmissionActionResult[], dispatched: DispatchedActions) => void;

	/**
	 * How a dispatch is narrowed and observed: the lane its runs wait in, which trigger items answer it, a context built
	 * earlier than the dispatch, a callback for when its actions ended (with the results and the sequence that was dispatched), before their results are reported, the step whose
	 * actions answer, and the actions to keep of that step.
	 */
	interface TriggerScope {
		readonly lane?: string;
		readonly accept?: (item: TriggerItem) => boolean | 'supersede';
		readonly context?: BuilderActionBaseContext;
		readonly onDispatched?: OnDispatched;
		/** The step whose actions answer, when it is not the one `context` is of, or the current one. */
		readonly step?: string;
		/** When given, only these actions of the step's sequence are dispatched, in their shape. */
		readonly only?: ReadonlySet<object>;
	}

	async function dispatchActions(
		input: Omit<ActionDispatchInput<TAction, BuilderActionBaseContext, FormActionTrigger>, 'signal'>,
		signal: AbortSignal,
		reportSubmit = true,
		onDispatched?: OnDispatched,
	): Promise<SubmissionActionResult[]> {
		const results = await dispatcher.dispatch({ ...input, signal });
		onDispatched?.(results, input.actions);
		if (results.length && !signal.aborted && (reportSubmit || input.trigger !== 'form_submit')) {
			await reportResults(results, input.trigger);
		}
		return results;
	}

	/**
	 * Dispatches a trigger for the current step's actions, which never rejects: a failing trigger is logged and reported.
	 *
	 * @remarks
	 * It does nothing while the runtime is not mounted, and its actions are cancelled by an unmount or a reset. A caller that
	 * publishes a state before dispatching passes the `context` it built before publishing, since a listener of the
	 * state may reset the form and change what the context would say, and the actions are those of the step that context
	 * is of, and not of the step the form is on by then (on one page, every active step's: see {@link actionsFor}).
	 */
	async function dispatchTrigger(
		trigger: FormActionTrigger,
		detail?: TriggerDetail,
		{ lane, accept, context, onDispatched, step, only }: TriggerScope = {},
	): Promise<void> {
		if (!mounted) return;
		const { signal } = triggerAbort;
		try {
			const stepActions = actionsFor(step ?? context?.stepId ?? progress.current);
			const actions = only ? keepActions(stepActions, only) : stepActions;
			if (!dispatcher.hasMatching(actions, trigger, accept)) return;
			await dispatchActions(
				{ actions, trigger, context: context ?? buildContext(undefined, detail), lane, accept },
				signal,
				true,
				onDispatched,
			);
		} catch (error) {
			logger.error(`Form action trigger ${trigger} failed`, loggableError(error));
		}
	}

	/** The latest commit of each field that is waiting for its check, so a newer commit of the field supersedes the wait. */
	const checking = new Map<string, symbol>();

	/**
	 * Dispatches `field_commit` for a commit the container published, once the committed value has been checked.
	 *
	 * @remarks
	 * The context's `field.valid` answers for the value of the commit, so the dispatch waits for `container.checkValidity` of the path,
	 * which waits for a rule still pending (a debounced or asynchronous one) and records and shows nothing, whatever the form's
	 * validation mode. The entries of `fields` that do not name the field are left alone before the wait. The commit ends the
	 * debounced run of every entry that names the field, pending or queued, when it arrives, so the value it replaced is not saved while
	 * the check is still pending, or when the check ends in no run; only then are the entries of `validity` kept
	 * for the value that suits them. A newer commit of the same field, a reset or an unmount ends the wait without a run.
	 *
	 * The check reads the value the field holds, which is the commit's unless a subscriber of the container wrote another one while
	 * the blur was published, so a commit whose value is no longer held is not checked: its verdict is `'unknown'`, like that of a
	 * check whose rules could not run (logged), and the commit that carries the new value, if any, answers for it. The lane is the
	 * field's path, so fields never wait on each other. The actions are those of the step that was current when the visit began, since a
	 * field that a step change unmounts commits after the change, and two steps can hold one path; on one page, every active
	 * step's (see {@link actionsFor}).
	 */
	async function dispatchCommit({
		path,
		value,
		previous,
		source,
	}: Extract<FormFieldEvent, { type: 'commit' }>): Promise<void> {
		if (!mounted) return;
		const { signal } = triggerAbort;
		const ofField = (item: TriggerItem): boolean => matchesFields(item.fields, [path]);
		const step = visitStep ?? progress.current;
		const actions = actionsFor(step);
		if (!dispatcher.hasMatching(actions, 'field_commit', ofField)) return;
		dispatcher.dispatchSync({
			actions,
			trigger: 'field_commit',
			context: buildContext(),
			lane: path,
			accept: (item) => ofField(item) && 'supersede',
			signal,
		});
		const turn = Symbol(path);
		checking.set(path, turn);
		try {
			let verdict: CommitVerdict = 'unknown';
			if (changedPaths(value, container.getValue(path)).length === 0) {
				try {
					verdict = (await container.checkValidity([path])) ? 'valid' : 'invalid';
				} catch (error) {
					logger.error(`The rules of '${path}' could not run for its field_commit`, loggableError(error));
				}
			}
			if (signal.aborted || checking.get(path) !== turn) return;
			await dispatchTrigger(
				'field_commit',
				{ field: { path, value, previous, valid: verdict === 'valid', source } },
				{ lane: path, accept: (item) => ofField(item) && answersValidity(item.validity, verdict), step },
			);
		} finally {
			if (checking.get(path) === turn) checking.delete(path);
		}
	}

	/** Turns what the container publishes of a visit into the field triggers. */
	function onFieldEvent(event: FormFieldEvent): void {
		if (event.type === 'commit') {
			void dispatchCommit(event);
			return;
		}
		const value = container.getValue(event.path);
		visitStep = progress.current;
		void dispatchTrigger(
			'field_focus',
			{ field: { path: event.path, value, previous: value, valid: undefined, source: event.source } },
			{
				lane: event.path,
				accept: (item) => matchesFields(item.fields, [event.path]),
			},
		);
	}

	/**
	 * Dispatches `form_unmount` for the current step's actions and does not wait for them, as the cleanup of `mount()` asks.
	 *
	 * @remarks
	 * It takes no signal, so nothing the unmount does aborts the actions and a request they started can finish, and nothing
	 * reports their results: the form is gone by then. `keepalive` and `sendBeacon` matter only when the page itself
	 * unloads, which is not an unmount. A failure is logged.
	 */
	function dispatchUnmount(): void {
		try {
			const actions = actionsFor(progress.current);
			if (!dispatcher.hasMatching(actions, 'form_unmount')) return;
			dispatcher.dispatchSync({ actions, trigger: 'form_unmount', context: buildContext() });
		} catch (error) {
			logger.error('Form action trigger form_unmount failed', loggableError(error));
		}
	}

	/**
	 * Dispatches `form_mount` unless it ran to its end, and settles it when it did.
	 *
	 * @remarks
	 * It runs once per runtime, and it is settled when its dispatch ended, before the results are reported. An unmount
	 * that aborted it before it ended puts back the actions the dispatcher reported as `skipped` (never started) or
	 * `cancelled` (threw an `AbortError`), and only those: an action whose handler returned is done, however late the
	 * abort was processed, and an action that stopped the run on purpose leaves what follows unrun. The actions put back are the ones at the `sequenceIndex` and `groupIndex` of those results, and not those with the same `id`, which a config does not keep unique. The retry runs once the
	 * cut run ended while the form is mounted, or on the next mount: under React's StrictMode, and when Radiant moves the
	 * element in the DOM, a mount is followed by an unmount and a mount before the first dispatch ends. A dispatch a reset
	 * aborted counts as settled, since a reset is not the form going away, and so does one whose results callback unmounts
	 * the form.
	 *
	 * Until it settled, `form_change` waits (see {@link reportValues}). With no `form_mount` action to run, in the form's
	 * and the current step's actions or among the actions a cut run owes, it is settled at once, without a dispatch.
	 */
	function dispatchMount(): void {
		if (mountState !== 'pending') return;
		const stepActions = actionsFor(progress.current);
		if (!dispatcher.hasMatching(mountOwed ? keepActions(stepActions, mountOwed) : stepActions, 'form_mount')) {
			finishMount();
			return;
		}
		mountState = 'running';
		const run = ++mountRun;
		mountSignal = triggerAbort.signal;
		const settle = (results: readonly SubmissionActionResult[] = [], dispatched: DispatchedActions = []): void => {
			if (mountRun !== run || mountState !== 'running') return;
			const unfinished = results.filter((result) => result.status === 'skipped' || result.status === 'cancelled');
			const owed = mountCut === run ? actionsAt(dispatched, unfinished) : new Set<object>();
			if (owed.size === 0) {
				finishMount();
				return;
			}
			mountOwed = owed;
			mountState = 'pending';
			if (mounted) dispatchMount();
		};
		void dispatchTrigger('form_mount', undefined, { onDispatched: settle, only: mountOwed }).then(() => settle());
	}

	/** Settles `form_mount` and lets `form_change` report what changed while it ran. */
	function finishMount(): void {
		mountState = 'done';
		mountOwed = undefined;
		if (mounted) reportValues();
	}

	/**
	 * Moves to `to`, marking `completed` steps complete: `step_leave`, then the new state, then `step_change` and `step_enter`.
	 *
	 * @param focus - Whether the host is asked to focus the step as soon as it is current, before `step_change` and `step_enter` run, so a slow action cannot make focus jump after the user has moved on.
	 * @remarks Only `next`, `back`, `goTo` and a submit that acts as `next` pass it, so a step left because it became skipped, or one entered to show its errors (which focus a field), never take focus from where the user is.
	 */
	async function move(op: Operation, to: string, completed: readonly string[] = [], focus = false): Promise<boolean> {
		if (progress.current === to) {
			setProgress(moveProgress(progress, to, completed));
			return live(op);
		}
		void dispatcher.flush();
		await dispatchTrigger('step_leave');
		if (!live(op)) return false;
		setProgress(moveProgress(progress, to, completed));
		if (focus) host.focusStep?.(to);
		await dispatchTrigger('step_change');
		if (!live(op)) return false;
		await dispatchTrigger('step_enter');
		return live(op);
	}

	/**
	 * Moves back to the nearest active step before the current one when the current one has become skipped.
	 *
	 * @remarks It never moves forward: that would skip a validation. A command in flight runs this when it ends.
	 */
	function reconcile(): void {
		if (operation || !mounted) return;
		const states = currentStates();
		const current = states.find(({ id }) => id === progress.current);
		if (!current?.skipped) return;
		const target = stepBefore(states, current.id);
		if (target === undefined) return;
		const op = begin('navigation');
		if (!op) return;
		move(op, target)
			.catch((error: unknown) => logger.error('Moving off a skipped step failed', loggableError(error)))
			.finally(() => end(op));
	}

	async function validateStep(op: Operation, id: string): Promise<Verdict> {
		const paths = stepPaths(id);
		if (paths.length === 0) return 'passed';
		try {
			return (await container.validate(paths, op.controller.signal)).outcome;
		} catch (error) {
			logger.error('Step validation could not run', loggableError(error));
			return 'failed';
		}
	}

	/** Validates the current step and moves on to the next active one; the caller has checked there is one. */
	async function advance(op: Operation): Promise<Exclude<NavigationOutcome, 'busy'>> {
		const from = progress.current;
		host.sync?.();
		if (!live(op)) return 'cancelled';
		const verdict = await validateStep(op, from);
		if (!live(op)) return 'cancelled';
		if (verdict === 'invalid') {
			const invalid = errorPaths(from);
			host.focus(invalid);
			void dispatchTrigger('step_invalid', { invalid });
			return 'invalid';
		}
		if (verdict === 'failed') void dispatchTrigger('step_invalid', { invalid: [] });
		if (verdict === 'overtaken' || verdict === 'failed') return verdict;
		const target = stepAfter(currentStates(), from);
		if (target === undefined) {
			setProgress(moveProgress(progress, from, [from]));
			return 'refused';
		}
		return (await move(op, target, [from], true)) ? 'moved' : 'cancelled';
	}

	/**
	 * Moves to the first active step that has an error and focuses its fields, or stays when none has: an error about the form itself belongs to no step.
	 *
	 * @remarks
	 * It serves a submission that was invalid and a server error that arrived after `onSubmit`, so an error is never on a step nobody can see.
	 * On one page every step is seen, so it focuses the fields in error on every step and moves nowhere.
	 */
	async function landOnErrors(op: Operation): Promise<boolean> {
		if (onePage) {
			const invalid = activeStepIds(currentStates()).flatMap(errorPaths);
			if (invalid.length > 0) host.focus(invalid);
			return live(op);
		}
		const first = activeStepIds(currentStates()).find((id) => errorPaths(id).length > 0);
		if (first === undefined) return live(op);
		if (first !== progress.current && !(await move(op, first))) return false;
		host.focus(errorPaths(first));
		return live(op);
	}

	async function runNavigation(task: (op: Operation) => Promise<NavigationOutcome>): Promise<NavigationOutcome> {
		const op = begin('navigation');
		if (!op) return 'busy';
		try {
			return await task(op);
		} finally {
			end(op);
		}
	}

	const next = (): Promise<NavigationOutcome> =>
		runNavigation(async (op) =>
			stepAfter(currentStates(), progress.current) === undefined ? 'refused' : advance(op),
		);

	const back = (): Promise<NavigationOutcome> =>
		runNavigation(async (op) => {
			const target = stepBefore(currentStates(), progress.current);
			if (target === undefined) return 'refused';
			return (await move(op, target, [], true)) ? 'moved' : 'cancelled';
		});

	const goTo = (id: string): Promise<NavigationOutcome> =>
		runNavigation(async (op) => {
			const states = currentStates();
			const target = states.find((state) => state.id === id);
			if (!target?.reachable) return 'refused';
			const order = activeStepIds(states);
			const at = order.indexOf(progress.current);
			const to = order.indexOf(id);
			if ((at !== -1 && to < at) || mode === 'free')
				return (await move(op, id, [], true)) ? 'moved' : 'cancelled';
			host.sync?.();
			const passed: string[] = [];
			for (const step of [progress.current, ...order.slice(at + 1, to)]) {
				const verdict = await validateStep(op, step);
				if (!live(op)) return 'cancelled';
				if (verdict === 'failed') void dispatchTrigger('step_invalid', { invalid: [] });
				if (verdict === 'overtaken' || verdict === 'failed') return verdict;
				if (verdict === 'invalid') {
					const invalid = errorPaths(step);
					if (!(await move(op, step, passed))) return 'cancelled';
					const stillInvalid = errorPaths(step);
					if (stillInvalid.length > 0) host.focus(stillInvalid);
					void dispatchTrigger('step_invalid', { invalid });
					return 'invalid';
				}
				passed.push(step);
			}
			return (await move(op, id, passed, true)) ? 'moved' : 'cancelled';
		});

	/**
	 * Parses the values that passed with the schema derived from the form, and then with the application's.
	 *
	 * @remarks
	 * A schema that throws is a broken contract too, and is reported as a mismatch of the form. The values are
	 * `TValues` because the config carries that type ({@link ValuesBrand}): it is what `ValuesOf` says the derived
	 * schema accepts, or the output of the application's schema, and this parse is what checks it. It is the one place
	 * that states so.
	 *
	 * `declared` is the derived schema's output, which is the values the form's elements write, for a native post: the
	 * application's schema may turn them into anything (a `Date`, a class) a form field cannot carry.
	 */
	async function checkSubmission(values: unknown): Promise<Checked<TValues>> {
		try {
			const derived = await parseValues(derivedSchema, values);
			if (!derived.ok) return derived;
			const parsed = appSchema ? await parseValues(appSchema, derived.values) : derived;
			return parsed.ok
				? { ok: true, declared: derived.values as FormValues, values: parsed.values as TValues }
				: parsed;
		} catch (error) {
			return { ok: false, issues: [{ message: errorMessage(error) ?? 'The values could not be checked.' }] };
		}
	}

	/**
	 * Records a refused submission and fires `form_submit_invalid` for it, once, whatever a listener of the new state does.
	 *
	 * @remarks The context is built before the state is published, because a listener may reset the form or clear its errors.
	 */
	function refuseSubmission(refused: FormSubmissionState, invalid: readonly string[]): void {
		submission = refused;
		const context = buildContext(undefined, { invalid });
		publish();
		void dispatchTrigger('form_submit_invalid', { invalid }, { context });
	}

	/**
	 * The issues `setServerErrors` gave the form itself in this submission, as submission failures with their own `type`,
	 * `params` and `message`.
	 *
	 * @remarks
	 * A submission clears the server's answers when it starts, so every server issue at {@link FORM_ROOT} is this
	 * submission's: what the host passed for the form, and the paths it named that the form does not declare. When
	 * `onSubmit` rejects after giving them, they are why it failed, so a Problem Details `detail` reaches the alert.
	 */
	function serverAnswerAboutForm(): readonly FormSubmissionIssue[] {
		return (container.getSnapshot().errors[FORM_ROOT]?.all ?? [])
			.filter((issue) => issue.source === 'server')
			.map(({ type, params, message }) => ({
				type,
				source: 'submission',
				...(params === undefined ? {} : { params }),
				...(message ? { message } : {}),
			}));
	}

	async function submitLastStep(op: Operation): Promise<SubmitOutcome> {
		host.sync?.();
		if (!live(op)) return 'cancelled';
		setSubmission({ status: 'validating', failures: NO_FAILURES, submitCount: submission.submitCount });
		if (!live(op)) return 'cancelled';
		let result: FormSubmitResult;
		try {
			result = await container.submit({}, op.controller.signal);
		} catch (error) {
			if (!live(op)) return 'cancelled';
			logger.error('Form validation failed:', loggableError(error));
			refuseSubmission(
				{
					status: 'error',
					failures: [submissionIssue('validationFailed', { message: errorMessage(error) })],
					submitCount: submission.submitCount,
				},
				[],
			);
			return 'failed';
		}
		if (!live(op)) return 'cancelled';
		if (result.outcome === 'overtaken') {
			setSubmission({ ...submission, status: 'idle' });
			return 'overtaken';
		}
		if (result.outcome === 'invalid') {
			refuseSubmission(
				{ status: 'idle', failures: NO_FAILURES, submitCount: submission.submitCount + 1 },
				Object.keys(container.getSnapshot().errors),
			);
			return (await landOnErrors(op)) ? 'invalid' : 'cancelled';
		}

		const parsed = await checkSubmission(result.values);
		if (!live(op)) return 'cancelled';
		if (!parsed.ok) {
			logger.error('The submitted values do not match what the form declares:', {
				issues: parsed.issues.map((issue) => `${issuePath(issue) || '(form)'}: ${issue.message}`),
			});
			refuseSubmission(
				{
					status: 'error',
					failures: parsed.issues.map((issue) =>
						submissionIssue('valueMismatch', { path: issuePath(issue) }),
					),
					submitCount: submission.submitCount,
				},
				parsed.issues.map((issue) => issuePath(issue) || FORM_ROOT),
			);
			return 'failed';
		}

		op.committed = true;
		setSubmission({ status: 'submitting', failures: NO_FAILURES, submitCount: submission.submitCount });
		void dispatcher.flush();
		const { setServerErrors } = result;
		const { values, declared } = parsed;
		const { signal } = lifecycleAbort;
		const { succeeded, results, failure } = await runSubmissionLifecycle<TAction>(
			(input) => dispatchActions(input, signal, false),
			{
				actions: actionsFor(progress.current),
				context: () => buildContext(values),
				hasMatching: (actions, trigger) => dispatcher.hasMatching(actions, trigger),
				onAction: (action) => onAction?.(action, values),
				onSubmit: onSubmit
					? () => (signal.aborted ? undefined : onSubmit(values, { setServerErrors, fetch: engine.fetch }))
					: undefined,
			},
		);
		if (signal.aborted) return 'cancelled';
		try {
			if (results.length && !signal.aborted) await onActionResults?.(results, 'form_submit');
		} catch (error) {
			logger.error('Action results callback failed:', loggableError(error));
		}
		if (succeeded && live(op)) {
			const redirectUrl = results.findLast((result) => result.success && result.redirectUrl)?.redirectUrl;
			if (redirectUrl) navigate(redirectUrl);
			else host.submitNatively?.(declared);
		}

		const count = submission.submitCount + 1;
		if (succeeded) {
			if (failure)
				logger.error('Form submission completed with a failing trigger:', loggableError(failure.error));
			setSubmission({ status: 'success', failures: NO_FAILURES, submitCount: count });
		} else if (failure) {
			logger.error('Form submission failed:', loggableError(failure.error));
			const answered = failure.phase === 'callback' ? serverAnswerAboutForm() : NO_FAILURES;
			setSubmission({
				status: 'error',
				failures:
					answered.length > 0
						? answered
						: [
								submissionIssue(failure.phase === 'callback' ? 'callbackFailed' : 'triggerFailed', {
									message: errorMessage(failure.error),
								}),
							],
				submitCount: count,
			});
		} else {
			setSubmission({
				status: 'error',
				failures: results
					.filter((outcome) => !outcome.success && outcome.shouldContinue === false)
					.map((outcome) =>
						submissionIssue('actionFailed', { actionId: outcome.actionId, message: outcome.error }),
					),
				submitCount: count,
			});
		}
		if (live(op)) await landOnErrors(op);
		return succeeded ? 'submitted' : 'failed';
	}

	/**
	 * @remarks A call whose signal gives its command up ends at once, whatever that command still waits for; the command
	 * then stops at its next check of {@link live}.
	 */
	async function submit({ signal }: { readonly signal?: AbortSignal } = {}): Promise<SubmitOutcome> {
		if (signal?.aborted) return 'cancelled';
		const before = !onePage && stepAfter(currentStates(), progress.current) !== undefined;
		const op = begin(before ? 'navigation' : 'submission');
		if (!op) return 'busy';
		let abort = (): void => {};
		const givenUp = new Promise<'cancelled'>((resolve) => {
			abort = () => {
				if (cancel(op)) resolve('cancelled');
			};
		});
		signal?.addEventListener('abort', abort);
		if (signal?.aborted) abort();
		try {
			if (!live(op)) return 'cancelled';
			return await Promise.race([givenUp, before ? advance(op) : submitLastStep(op)]);
		} finally {
			signal?.removeEventListener('abort', abort);
			end(op);
		}
	}

	/**
	 * Returns the submission and the steps to the start, and cancels what a reset leaves behind, when the container was reset.
	 *
	 * @remarks
	 * The one place that sees every reset, whoever made it, so it dispatches `form_reset` once, for the first step's
	 * actions and on the new trigger signal the reset installed. A reset that happened while the runtime was not mounted fires nothing.
	 */
	function syncGeneration(): void {
		const { generation: current } = container.getSnapshot();
		if (current === generation) return;
		generation = current;
		derivedResults?.sync();
		revoke();
		dispatcher.cancel();
		triggerAbort.abort();
		triggerAbort = new AbortController();
		submission = IDLE;
		replaceProgress(startProgress(firstStep));
		void dispatchTrigger('form_reset');
	}

	/**
	 * Moves the baseline `form_change` compares against to the values a reset restored, as soon as the container announces it.
	 *
	 * @remarks
	 * It listens from the start of the runtime, first, so that it sees a reset before anything else does: a listener of the
	 * runtime that changes the container while the reset is announced starts a nested notification, and a reset made while
	 * the runtime is unmounted is seen as well, so an edit made after it is compared with the values the reset restored. A
	 * reset is `form_reset`, never a `form_change`; `onChange` still reports it, from its own baseline.
	 */
	container.subscribe(() => {
		const snapshot = container.getSnapshot();
		if (snapshot.generation === observedGeneration) return;
		observedGeneration = snapshot.generation;
		changeBaseline = snapshot.values;
	});

	/**
	 * Reports a change of the values to the `form_change` actions, with the paths that changed since the last report, and to `onChange`.
	 *
	 * @remarks
	 * Until `form_mount` settled, `form_change` is not dispatched and the baseline stays where it was, so the report that
	 * {@link finishMount} makes then names every path that changed meanwhile, with the values current then. Values put back
	 * to the baseline meanwhile are no change, and fire nothing. `onChange` does not wait.
	 *
	 * `onChange` gets the values the container holds when it is called, read after the actions were started: an action
	 * that resets the form synchronously has already announced the reset to `onChange`, and the values it was about to
	 * report are the discarded edit.
	 */
	function reportValues(): void {
		const { values } = container.getSnapshot();
		if (mountState === 'done' && !Object.is(changeBaseline, values)) {
			const changed = changedPaths(changeBaseline, values);
			changeBaseline = values;
			if (changed.length > 0) {
				void dispatchTrigger(
					'form_change',
					{ changed },
					{ accept: (item) => matchesFields(item.fields, changed) },
				);
			}
		}
		const { values: current } = container.getSnapshot();
		if (Object.is(reportedValues, current)) return;
		reportedValues = current;
		try {
			onChange?.(current);
		} catch (error) {
			logger.error('The onChange callback failed.', loggableError(error));
		}
	}

	function onContainerChange(): void {
		syncGeneration();
		derivedResults?.invalidate();
		publish();
		reconcile();
		reportValues();
	}

	/** What was read of the runtime this one replaces, until this one took over or was mounted. */
	let replacing = replaced;

	/**
	 * Reads the replaced runtime again and, when anything changed since this one was made, starts over from it.
	 *
	 * @remarks
	 * Everything a runtime takes from the one it replaces goes through the functions this one was made with, so it is the
	 * runtime that would be made now. The replaced one takes over first: it may never have been shown itself.
	 */
	function takeOver(): void {
		const read = replacing;
		replacing = undefined;
		if (!read) return;
		read.from.takeOver?.();
		const now = readReplaced(read.from);
		if (
			now.snapshot === read.snapshot &&
			now.runtime === read.runtime &&
			now.visit?.path === read.visit?.path &&
			Object.is(now.visit?.at, read.visit?.at)
		) {
			return;
		}
		internals.batch(() => {
			internals.restart(carryStart(now));
			bindDefaults(now);
		});
		mountedAt = Date.now();
		stepStartedAt = mountedAt;
		progress = progressFrom(now);
		serverSnapshot = startSnapshot();
		changeBaseline = baselineFrom(now.snapshot.values);
		reportedValues = changeBaseline;
		publish();
	}

	const runtime: FormRuntime = {
		container,
		config,
		submissionSchema: derivedSchema,
		formatIssue: engine.getIssueFormatter(),
		takeOver,
		mount() {
			replacing = undefined;
			if (lifecycleAbort.signal.aborted) lifecycleAbort = new AbortController();
			if (triggerAbort.signal.aborted) triggerAbort = new AbortController();
			syncGeneration();
			mounted = true;
			const stopDerivations = derivedResults?.mount();
			const stopObserving = container.subscribe(onContainerChange);
			const stopFieldEvents = container.subscribeFieldEvents(onFieldEvent);
			reportValues();
			publish();
			reconcile();
			dispatchMount();
			let stopped = false;
			return () => {
				if (stopped) return;
				stopped = true;
				mounted = false;
				stopDerivations?.();
				stopObserving();
				stopFieldEvents();
				void dispatcher.flush();
				dispatchUnmount();
				if (mountState === 'running' && !mountSignal?.aborted) mountCut = mountRun;
				lifecycleAbort.abort();
				triggerAbort.abort();
				internals.abortChecks();
				revoke();
				publish();
			};
		},
		getDerived,
		getServerDerived,
		retryDerived,
		getSnapshot,
		getServerSnapshot: () => serverSnapshot,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		next,
		back,
		goTo,
		submit,
		clearSubmission() {
			if (submission.status === 'idle' && submission.failures.length === 0) return;
			setSubmission({ ...submission, status: 'idle', failures: NO_FAILURES });
		},
	};
	openVisits.set(runtime, () => internals.visit());
	return runtime;
}
