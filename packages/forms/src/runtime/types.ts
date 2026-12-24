import type { DerivedResult } from '../derivations/types.js';
import type { ParsedActionSequence } from '@schema-engine/actions';
import type { FormEngineRuntime } from '../engine/form-engine.js';
import type { FormActionConfig, SubmissionActionResult } from './submission-lifecycle.js';
import type { FormStepState, StepNavigationMode } from '../engine/step-machine.js';
import type { ValidationStep } from '../engine/value-validation.js';
import type { SubmissionSchema } from '../engine/submission-schema.js';
import type { FormFetch } from '../lib/form-fetch.js';
import type { FormActionTrigger } from '../actions/index.js';
import type { DefaultValuesOf } from '../builder/form-values.js';
import type { ValuesBrand } from '../lib/normalized-form-config.js';
import type {
	FormStateContainer,
	FormStateContainerConfig,
	FormStateErrorsInput,
	FormIssueFormatter,
	FormStateHydration,
	FormSubmissionIssue,
} from '../state-container/types.js';

/** The nested values of a form, as the container holds them and a submission hands them over. */
export type FormValues = Readonly<Record<string, unknown>>;

/** What `onSubmit` is given besides the values that passed. */
export interface FormSubmitHelpers {
	/** Shows the server's answer to this submission, by path; `FORM_ROOT` stands for the form. */
	setServerErrors: (errors: FormStateErrorsInput) => void;
	/**
	 * The engine's `fetch`: the request to send the values with.
	 *
	 * @remarks It applies the engine's CSRF policy to a same-origin unsafe request, so a submit callback adds no token itself.
	 */
	fetch: FormFetch;
}

/**
 * How a command ended.
 *
 * @remarks
 * - `moved`: the current step changed.
 * - `submitted` and `failed`: a submission ran and its actions and `onSubmit` succeeded or did not. Why it
 *   failed is in `snapshot.submission.failures`, never in the return value.
 * - `invalid`: validation found errors, which are shown and focused.
 * - `overtaken`: an edit or a row move outran the check, so there is no verdict: nothing is shown or focused.
 * - `refused`: there was nowhere to go, or the step is unknown, skipped or not reachable.
 * - `busy`: another command was running.
 * - `cancelled`: a reset, an unmount or the `signal` of a submit revoked the command. What it had already done, such as publishing a step
 *   change, stays done.
 */
export type FormRuntimeOutcome =
	'moved' | 'submitted' | 'failed' | 'invalid' | 'overtaken' | 'refused' | 'busy' | 'cancelled';

/** How `next()`, `back()` and `goTo()` ended. */
export type NavigationOutcome = Extract<
	FormRuntimeOutcome,
	'moved' | 'failed' | 'invalid' | 'overtaken' | 'refused' | 'busy' | 'cancelled'
>;

/** How `submit()` ended: before the last active step it acts as `next()`, so it can end `moved`. */
export type SubmitOutcome = Extract<
	FormRuntimeOutcome,
	'moved' | 'submitted' | 'failed' | 'invalid' | 'overtaken' | 'refused' | 'busy' | 'cancelled'
>;

/**
 * Where a submission is: `idle` until one starts, `validating` while its validation runs, `submitting` once it passed and the actions and `onSubmit` run, then how it ended.
 *
 * @remarks A submission that is `invalid` or `overtaken` goes from `validating` back to `idle` and is never `submitting`: submission starts, for the `form_submit_start` trigger and for a renderer's own start event, once it passed validation.
 */
export type SubmissionStatus = 'idle' | 'validating' | 'submitting' | 'success' | 'error';

/**
 * Whether a submission is in progress: its validation or its actions are running.
 *
 * @remarks The one definition of busy, which the runtime's revoke and every renderer's submit button, label and busy state share.
 */
export function isSubmissionBusy(status: SubmissionStatus): boolean {
	return status === 'validating' || status === 'submitting';
}

/**
 * What the form reports about its submissions.
 *
 * @remarks `failures` explain an `error` status and are empty otherwise. They are issues, so the form's one formatter words them.
 */
export interface FormSubmissionState {
	readonly status: SubmissionStatus;
	readonly failures: readonly FormSubmissionIssue[];
	/** The submissions that ended, whether they passed or failed validation, since the form was created or reset. */
	readonly submitCount: number;
}

/** What a runtime reports: its submission, and its steps. */
export interface FormRuntimeSnapshot {
	readonly submission: FormSubmissionState;
	/** The id of the current step. */
	readonly current: string;
	/** A `next`, `back`, `goTo` or a submit that acts as `next` is running. */
	readonly navigating: boolean;
	/** Every step in config order, skipped ones included. */
	readonly steps: readonly FormStepState[];
}

/**
 * What an application reads of a form's wizard: where it is, and the commands that move it.
 *
 * @remarks
 * The commands are those of the form's runtime and end with an outcome (`'moved'`, `'invalid'`, `'busy'`, ...). `steps` lists every
 * step in order with its `title`, `skipped`, `visited`, `complete` and `invalid`; a skipped step is passed over by `next` and `back` and refused by `goTo`.
 * Each renderer exposes it its own way: `useFormWizard` in React, `FormController.wizard` in Radiant.
 */
export type FormWizard = Pick<FormRuntimeSnapshot, 'current' | 'steps' | 'navigating'> &
	Pick<FormRuntime, 'next' | 'back' | 'goTo'>;

/** What only the renderer can do. */
export interface FormRuntimeHost {
	/**
	 * Focuses the first control with an error among `paths`.
	 *
	 * @remarks The paths are those of the fields that have an error; the host picks the first in the document. The list may be empty (a rule that could not run records no field error), and the host then focuses nothing.
	 */
	focus(paths: readonly string[]): void;
	/**
	 * Moves focus to the step the user just arrived on, so a keyboard or screen reader user keeps their place.
	 *
	 * @remarks
	 * Called as soon as `next`, `back`, `goTo` or a submit that acts as `next` makes a step current, before the `step_change` and `step_enter` actions run, with the id of the new current step. It is not called for a step that is left because it became skipped, nor when the move is to show errors (`host.focus` runs then). The renderer may not have drawn the step yet, and should leave focus alone when the user has moved it elsewhere. A host without it moves no focus.
	 */
	focusStep?(id: string): void;
	/** Writes the controls' values to the container and reports their native validity, as a submit does, before a check. */
	sync?(): void;
	/**
	 * Called once a submission succeeded, after its actions and `onSubmit`, with the values the form declares, so a host whose form can post natively may do it with them.
	 *
	 * @remarks The values are what the form's elements write, checked by the schema derived from them, and not what the application's schema made of them (a `Date`, a class): a form posts what its fields hold. The host decides whether it posts, because a renderer always passes a stable `onSubmit` wrapper and the runtime cannot tell whether the application gave one: Radiant posts when it did not. The navigation cannot cut off the success and complete triggers, which ran first.
	 */
	submitNatively?(values: FormValues): void;
}

/** A step of the config the runtime reads. */
export interface FormRuntimeStep<TAction extends FormActionConfig = FormActionConfig> extends ValidationStep {
	readonly id: string;
	/** Carried to the step's {@link FormStepState.title}. */
	readonly title?: string;
	/** Actions dispatched after the form's on every trigger while this step is current. */
	readonly actions?: ParsedActionSequence<TAction>;
}

/** The normalized form config, in the shape the runtime reads. */
export interface FormRuntimeConfig<
	TAction extends FormActionConfig = FormActionConfig,
> extends FormStateContainerConfig {
	readonly id?: string;
	readonly navigation?: StepNavigationMode;
	readonly actions?: ParsedActionSequence<TAction>;
	/**
	 * The derivations the form lists, which {@link FormRuntime.getDerived} answers for.
	 *
	 * @remarks Typed by what the entries must have, since `validateForm` already checked the rest: see `FormDerivationInput`.
	 */
	readonly derivations?: readonly {
		readonly $type: string;
		readonly id: string;
		readonly inputs: Readonly<Record<string, unknown>>;
	}[];
	readonly steps: readonly FormRuntimeStep<TAction>[];
	/**
	 * The form's view, whose recipe says how the steps are shown.
	 *
	 * @remarks A single-step recipe shows every step on one page, so the runtime treats them as one: see {@link FormRuntime.submit}.
	 */
	readonly view?: { readonly $type: string };
}

/**
 * What {@link createFormRuntime} builds a runtime from.
 *
 * @template TValues - The values a submission holds, which the form's config carries ({@link ValuesBrand}); {@link FormValues} when it is not typed. It is inferred from `config`, which the runtime has parsed every submission against before it reaches a callback.
 */
export interface CreateFormRuntimeOptions<TAction extends FormActionConfig = FormActionConfig, TValues = FormValues> {
	/** The engine, for its validation registry, its actions and its `fetch`. */
	engine: FormEngineRuntime;
	config: FormRuntimeConfig<TAction> & ValuesBrand<TValues>;
	/** Values the form starts from, over the defaults of its fields. */
	defaults?: DefaultValuesOf<TValues>;
	/** The snapshot of a container that rendered the form on the server, to start from. */
	snapshot?: FormStateHydration;
	/**
	 * The fields with a bound default that start as the user's, as the `owned` of a snapshot lists them, so a stored
	 * record loaded through `defaults` keeps the hand edits of those fields when the values their derivations read change.
	 * Ignored with `previous`, as `snapshot` is, with a form that binds no default, and when `snapshot` carries its own.
	 *
	 * @remarks Application code stores `owned` of the snapshot next to the record. A path that is not a bound default is
	 * ignored, and a list that is not an array of strings throws, whether or not it applies. `reset(values, { owned })` does the same later.
	 */
	owned?: readonly string[];
	/**
	 * The errors of a refused submission of the values the form starts from, by field path, which the container holds as
	 * server errors from the start (see `FormStateContainerOptions.serverErrors`). Ignored with `previous`, as `snapshot` is.
	 */
	serverErrors?: FormStateErrorsInput;
	/**
	 * The runtime this one replaces because the form's config (or engine) changed while the form was in use, so the user keeps what they entered.
	 *
	 * @remarks
	 * The new runtime starts from the values the new config starts with, holding each value the user changed whose path
	 * the new config still has with the same `$type` (a list keeps its rows by the same rule); a removed field is dropped,
	 * and a new field, a field whose `$type` changed, a field the user never changed and a kept value the new value schema
	 * refuses start from their defaults. A list keeps its row ids. Dirty is measured against the new defaults, which are
	 * also what a reset restores. Touched marks, errors, warnings, native facts and server errors start empty, since they
	 * were the previous rules' verdicts, and the submission starts idle. The current step is kept when the new config
	 * has a step with its id (on mount the runtime moves back off it if it is skipped), with the visited and complete
	 * steps that still exist; otherwise the form starts on its first step. A visit that is open goes on when its field
	 * survives, with no second `field_focus`, and leaving the field commits against the value on arrival. When the values differ from the previous
	 * runtime's, `onChange` reports them on mount and one `form_change`, once `form_mount` settled, names the paths that
	 * changed. `form_mount` runs as for any new runtime. `snapshot` and `serverErrors` are ignored.
	 */
	previous?: FormRuntime;
	host: FormRuntimeHost;
	/** Called with the values that passed validation and matched the form's value schemas, after the submit actions and before the success trigger. */
	onSubmit?: (data: TValues, helpers: FormSubmitHelpers) => void | Promise<void>;
	/**
	 * Called when the values change, never for an error, a touch or a validation result.
	 *
	 * @remarks
	 * What it throws is logged, as for a `subscribe` listener, and stops nothing. It is called synchronously and what it
	 * returns is not read, so an async function handles its own rejections, unlike `onSubmit`, `onAction` and
	 * `onActionResults`, which the runtime awaits.
	 */
	onChange?: (data: FormValues) => void;
	/** Called with each submit action that succeeded, and the values that passed. Typed by the engine's actions. */
	onAction?: (action: TAction, data: TValues) => void | Promise<void>;
	/**
	 * Takes the page to the `redirectUrl` a submit action asked for, once the whole submission succeeded.
	 *
	 * @remarks
	 * Called at most once, after every submit action and `onSubmit` succeeded and the success trigger ran, with the
	 * `redirectUrl` of the last successful submit action that set one. It replaces
	 * {@link FormRuntimeHost.submitNatively} for that submission, since a native post would load a page of its own.
	 * Defaults to {@link defaultNavigate}: `location.assign` where `globalThis.location` exists, and nothing on a server.
	 */
	navigate?: (url: string) => void;
	/**
	 * Called with the results of every trigger that ran actions, and once with those of the submit actions.
	 *
	 * @remarks
	 * A debounced run reports on its own when it ends, under its trigger, apart from the dispatch that armed it, and not
	 * when a newer run or a reset aborted it. `form_unmount` reports nothing, and neither does a dispatch whose signal an
	 * unmount or a reset aborted.
	 */
	onActionResults?: (results: readonly SubmissionActionResult[], trigger: FormActionTrigger) => void | Promise<void>;
}

/** One instance of a form's lifecycle and wizard navigation, shared by every renderer. */
export interface FormRuntime {
	/** The form state: values, field state, validation and the captured submission. */
	readonly container: FormStateContainer & Pick<Required<FormStateContainer>, 'write'>;
	/** The normalized config the runtime was created from. */
	readonly config: FormRuntimeConfig;
	/**
	 * The submitted values of the form as a Standard Schema, composed once from the config's elements.
	 *
	 * @remarks The schema every submission is checked against, so a tool that builds values for the form reads it from here and cannot drift from the runtime's.
	 */
	readonly submissionSchema: SubmissionSchema;
	/** The engine's `formatIssue`, which a form without one of its own words its issues with. */
	readonly formatIssue: FormIssueFormatter | undefined;
	/**
	 * Starts over from the runtime this one replaces, as that one is now.
	 *
	 * @remarks
	 * For a renderer that shows a runtime some time after it made it, as React does when it holds back a commit: the
	 * visitor goes on in the form on screen meanwhile. Call it when the new form is shown, before its controls report to
	 * this runtime's container and before {@link mount}: the runtime is then the one that would be made at that moment, with
	 * the values, the rows, the fields that are the user's, the open visit and the step of the replaced one. It works once,
	 * starts no validation and publishes no field event, and does nothing for a runtime that replaces none or is mounted.
	 *
	 * Optional, since the type may be implemented by hand; `createFormRuntime` always provides it.
	 */
	takeOver?: () => void;
	/**
	 * Starts the runtime: dispatches `form_mount` once per runtime, and watches the values for `form_change` and `onChange`.
	 *
	 * @remarks The returned function stops the watch, starts the pending debounced runs without aborting them, fires `form_unmount` without waiting for it or reporting its results, aborts the triggers in flight and revokes any command in flight (`next`, `back`, `goTo`, `submit`), which ends `'cancelled'`. Mounting again is allowed. When an unmount aborted `form_mount` before it settled (React's StrictMode, a DOM move of a Radiant form), the actions it reported as `skipped` or `cancelled`, and no other, run again once the cut dispatch has ended and the form is mounted; a `form_mount` that settled is not repeated. The `form_change` actions wait until `form_mount` settled, and then one `form_change` reports what changed meanwhile.
	 */
	mount: () => () => void;
	/**
	 * The result of the derivation `id` for the values the form holds now, or `undefined` when the form lists none by that id.
	 *
	 * @remarks
	 * Computed when asked and kept while the inputs stay the same, so it is as cheap to call on every render as it is to
	 * call once, and a derivation no one asks for is never called. It answers for the start values before the runtime is
	 * mounted, as server markup needs. The answer is read-only and the same object while its content is.
	 *
	 * A derivation that runs synchronously changes only when the form's values or what takes part change, so a `subscribe`
	 * listener that reads `getDerived` again sees it. One that runs over time is `pending` until its answer arrives, keeping the
	 * last answer in `value`, and the runtime notifies `subscribe` listeners when it settles, so a listener, or a selector over
	 * `getDerived(id)` given to React's `useSyncExternalStore`, reads the settled result then: the object is the same until it
	 * changes, and `getSnapshot` is not what changes. Before the runtime is mounted such a derivation is `idle`, so server
	 * markup and the first client render agree and nothing is requested; mounting starts it. It is aborted when its inputs change
	 * or stop being usable, when the form resets and when the runtime unmounts, and a call starts none while the bound
	 * elements that read it take part nowhere (see {@link DerivedResult}).
	 */
	getDerived: (id: string) => DerivedResult | undefined;
	/**
	 * The result of the derivation `id` as it was before the form was mounted, over the container's server snapshot.
	 *
	 * @remarks
	 * What the server rendered, however long after mount it is read, so it is the server snapshot of `getDerived` for a
	 * renderer that hydrates part of a form late: give it as React's `getServerSnapshot`. A synchronous derivation is
	 * answered over the start values and an asynchronous one is `idle` with reason `unmounted`. It starts no request.
	 *
	 * Optional so that a runtime written by hand need not have it; `createFormRuntime` always gives it.
	 */
	getServerDerived?: (id: string) => DerivedResult | undefined;
	/**
	 * Asks again for the derivation `id` when its result is an `error`, keeping every value of the form: what a "Try again"
	 * control calls.
	 *
	 * @remarks
	 * The error is dropped and the derivation is asked for the inputs it has now, without waiting out its `debounce`, so it
	 * is `pending`, with its last answer in `value`, and `subscribe` listeners are told. One that failed because a
	 * derivation it reads failed asks for that one again, and follows its answer. It does nothing for a result that is not
	 * an `error` with the values of now, and for an id the form lists none by. A synchronous `derive` is pure,
	 * so it fails as before, and so does a `path` that names nothing in a `ready` answer. A derivation that only hidden
	 * elements read is asked when one of them shows. `submit` and `validate` retry nothing by themselves.
	 *
	 * Optional so that a runtime written by hand need not have it; `createFormRuntime` always gives it.
	 */
	retryDerived?: (id: string) => void;
	getSnapshot: () => FormRuntimeSnapshot;
	getServerSnapshot: () => FormRuntimeSnapshot;
	/**
	 * Calls `listener` after each change of the snapshot and of a derived result; returns the function that stops.
	 *
	 * @remarks A listener that throws is logged and stops nothing. It is not awaited, as `onChange` is not.
	 */
	subscribe: (listener: () => void) => () => void;
	/** Validates the current step and moves to the next active one. */
	next: () => Promise<NavigationOutcome>;
	/** Moves to the previous active step, without validating. */
	back: () => Promise<NavigationOutcome>;
	/** Moves to the step `id`: back always, forward as the form's `navigation` allows. */
	goTo: (id: string) => Promise<NavigationOutcome>;
	/**
	 * Acts as `next()` before the last active step; on it, validates every active step, runs the actions and `onSubmit`.
	 *
	 * @remarks
	 * When the form's view is a single-step recipe, every step is on one page, so it submits from any step. Then each
	 * trigger runs the form's actions and those of every active step (the action context still names the current step,
	 * the first), and an invalid submission focuses the fields in error on every step without moving.
	 *
	 * Aborting `signal` gives up the command this call started, at once, without waiting for its rules, step actions, a
	 * derived default or bound options (an action already started still finishes), and it ends `'cancelled'`: nothing else
	 * is given up, a `'busy'` call gives up nothing, and a submission whose actions started runs to its end. Errors the
	 * command recorded stay. A signal that is aborted already starts nothing.
	 */
	submit: (options?: { readonly signal?: AbortSignal }) => Promise<SubmitOutcome>;
	/** Hides the outcome of the last submission: the status goes back to `idle` and the failures are dropped. */
	clearSubmission: () => void;
}
