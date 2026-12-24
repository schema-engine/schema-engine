# Form runtime

`createFormRuntime` is one framework-free instance per rendered form, shared by every renderer. It owns the
lifecycle around the [state container](../state-container/README.md): action dispatch, submission state and
wizard navigation. Before it, React and Radiant each kept a copy of that, and the copies drifted. Vocabulary:
[CONTEXT.md](../../../../CONTEXT.md#form-runtime).

```ts
const runtime = createFormRuntime({
	engine,
	config, // the normalized form config
	defaults, // optional: over the defaults of the fields
	snapshot, // optional: the server's container snapshot, to hydrate from
	serverErrors, // optional: field errors for a refused native post
	previous, // optional: the runtime this one replaces after a config change, whose values it keeps
	host: { focus: (paths) => …, sync: () => ruiForm.sync(), submitNatively: () => … },
	onSubmit, onChange, onAction, onActionResults, // onAction is typed by the engine's actions
});

const unmount = runtime.mount(); // form_mount once per runtime, and the change watch; the cleanup revokes anything in flight
runtime.container; // the form state
runtime.getSnapshot(); // { submission: { status, failures, submitCount }, current, navigating, steps }; `FormWizard` is its `current`, `steps`, `navigating` and `next`/`back`/`goTo`
runtime.getServerSnapshot();
runtime.getDerived('years-left'); // the held result of a derivation (idle, pending, ready or error), computed when read; `context.form.getDerived` in an action answers the same, and `retryDerived(id)` asks a failed one again; an asynchronous one (`async: true`) is `idle` with reason `unmounted` until `mount()` and tells `subscribe` listeners when it settles
runtime.getServerDerived('years-left'); // the result before mount, over the server snapshot: a renderer's `getServerSnapshot`
runtime.subscribe(listener);

await runtime.next(); // NavigationOutcome
await runtime.back();
await runtime.goTo('payment');
await runtime.submit(); // SubmitOutcome; submit({ signal }) gives up what it started when the signal aborts
runtime.clearSubmission();
```

## Ownership

| Container                                                                                              | Runtime                                                                                                                                                                                                                             | Renderer                                                                 |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Values, field state, validation, participation (skipped steps too), the captured submission, `reset()` | Submission status, the one lock, `form_mount`, `form_change` / `onChange`, `field_focus` / `field_commit` (from the container's field events), every action dispatch, step state and navigation, the action context, submit as Next | The element and its context, focus, `sync`, native submit and its events |

The runtime builds the container itself, so no renderer can differ in its timing, payload or participation.

## The values a submission holds

After `container.submit()` passes and before the submit actions, the runtime parses the values with
`engine.submissionSchema(config)` (the schema composed from each input's `value` declaration), and then with the
application's schema when the form was bound to one by `engine.validateForm(json, { values })`. The parse output is what
`onSubmit`, `onAction` and the action context's `formData` receive; `submitNatively` gets the values the form declares (the derived schema's output, before the application's schema), so a native post sends what the fields hold even when the application's schema turns them into a `Date`.
Each field's value declaration has already run with its rules in `container.submit()`, so a value it refuses is the
field's error (`valueMismatch`, `source: 'validation'`), shown and focused like a rule's, and the submit ends `invalid`.
What is left for the parse is what no field holds: a list or a group whose value has the wrong shape, an asynchronous
value schema, and the application's schema.
A mismatch is a broken element contract, not a user error: the submission ends `failed` with status `error` and a
form-level failure of type `valueMismatch` (`params: { path }`, one per mismatched path), the error is logged, and
neither the actions nor `onSubmit` run. It is not an attempt (`submitCount` does not move), like a `validationFailed`.
A field error that no rendered control shows is not moved to form level: the runtime cannot tell which controls show
errors, so the submit ends `invalid` and `form_submit_invalid` names the path in `invalid`.

## The values a form starts with

`defaults` are checked against a partial of the schema, and then the values the form starts with: the config's own defaults (each field's `defaultValue` and the rows a list starts with) with `defaults` merged over them. A default that does not match its field is dropped at the deepest path the check knows and nowhere above it, and a warning names the paths: a leaf in a group or a cell of a row goes alone, and a row of a list of values keeps its place with `''`, the value a new row holds with no default, so the rows keep their indexes and row ids. A refused default is not a value, so the path then starts from the next default in rank that matches: a field's own `defaultValue` under a group's `defaultValue` that its field refuses (a group default of `'x'` leaves its fields' own defaults in place), the second of two defaults at one level, or the other source's default. When none matches it starts as if it had none, and its own rules ask the user for it. The warning names a config default once at its template path (`items.a`), not once per seeded row; `checkStartValues` lists each row's path. A list whose value is refused, with nothing to fall back to, starts with no rows, not `minItems` of them. A config default that a `defaults` entry overrides is never used, and never reported. The form still renders. `collectStartValues(engine, config, defaults)` computes these values, so a renderer that renders a form before its runtime exists (Forms Radiant's server render) starts from the values the runtime will.

`checkStartValues(engine, config, defaults)` is the same computation as a report, for an authoring tool or a test: `{ values, dropped, conflicts }`, where each `dropped` entry has its `path`, its `origin` (`defaultValues` or `config`), its `reason` (`mismatch`, or `unchecked` when the value schema throws or is asynchronous) and the parse `message`, and each conflict names the field's template path and the config keys of the default `kept` and the one `dropped` (`steps.1.elements.0.defaultValue`). It logs nothing; `collectStartValues` is its `values`, with the warnings written from it.

Among config defaults the outer one wins, at every level: a group's record `defaultValue`, a list's own `defaultValue` rows, the rows an outer default gives a list and a list's `initialValues` (the record a new row starts from) beat a field's own `defaultValue` for what they give, and the field's own fills only what they leave out, in seeded and added rows alike. That is ordinary authoring, not a conflict, and is not reported. Of two defaults at the same level (one name with a default in two steps), the first in document order is used, key by key: that is a conflict, and a warning names the field and the config key of both. The config is never refused for it, since it may come from a server the application does not control. A conflict a `defaults` entry decides (it gives the field's value, or its rows end before a row a list's own `defaultValue` gives) is not reported.

The same `defaults` object (or none) computed again for the same config is not reported again, so a renderer that computes the values for its markup and then starts its runtime warns once.

## A config change

A form whose config (or engine) changes while it is in use, as in a live editor or builder, gets a new runtime created with `previous`, the runtime it replaces, so the user keeps what they entered. Both renderers do this. The rule:

- A value is kept when the user changed it (its path is dirty) and the new config has a field at the same path with the same `$type`. A named group or a dotted name is followed into, so a field keeps its value by its path.
- A list whose path and `$type` survive keeps its rows and their row ids; in each row a child follows the same rule, so a child added to the rows starts each kept row from its default and a removed one is dropped.
- A removed field is dropped. A new field, a field whose `$type` changed and a field the user never changed start from their defaults, so an edited `defaultValue` shows.
- A kept value the new field's value schema refuses (a select option that is gone) starts from its default: the control could not show it, and it could only be the field's `valueMismatch` error. A value only the new rules refuse is kept, and validation reports it.
- Dirty is measured against the new defaults, which `reset()` restores. Touched marks and every issue start empty, since they were the old rules' verdicts, and the submission starts idle.
- The current step is kept when the new config has a step with its id, with the visited and complete steps that survive (a kept step that is now skipped is left on mount, as always); otherwise the form starts on its first step.
- A visit that is open goes on in the new container when its field survives by the same rule: no `field_focus` runs, and leaving the field validates it and commits against the value on arrival (or the one the new config gave it).
- The new runtime reads the previous one when it is made. A renderer that shows it later, as React does when it holds back a commit, calls `takeOver()` then, before it connects the controls and mounts. The runtime starts over through the code that made it, so it is the one that would be made at that moment: its values, row ids, `owned` fields, derived defaults, open visit, step and first report.
- When the values differ from the previous runtime's, `onChange` reports them on mount and one `form_change` names the changed paths once `form_mount` settled; a change that touched no value reports nothing. `form_mount` runs as for any new runtime, and `snapshot` and `serverErrors` are ignored.

`createFormRuntime<TAction, TValues>` types the callbacks by `TValues`, the values type of the config, which a renderer
passes.
There is no `runtime.reset()` and no `dispose()`: `container.reset()` is the only reset, and the cleanup of
`mount()` is the only teardown.

## The host

`host` is what only the renderer can do:

- `focus(paths)`: focuses the first control with an error among `paths` (the paths of the step's fields that
  have an error); the host picks the first in its document. React gives the field registry's `focusFirst`;
  Radiant the first invalid `se-field` / `rui-field` in document order.
- `focusStep(id)` (optional): focuses the step the user arrived on, called as soon as `next`, `back`, `goTo` or a submit
  that acts as `next` makes a step current, so a keyboard or screen reader user keeps their place. It is not called for a
  step left because it became skipped, nor when errors take focus. Both renderers wait for the step to be shown, then
  focus its container unless the user has put focus elsewhere.
- `sync()`: writes the controls' values into the container and reports their native validity, as a submit
  does. The runtime calls it before it validates for `next`, `goTo` and `submit`, and before an action's
  `form.validate()` or `form.checkValidity()`. React has none: its controls write as the user types.
- `submitNatively(values)`: called, with the values the form declares, once a submission succeeded, after its actions and `onSubmit` (so the navigation
  cannot cut off the success and complete triggers). The host decides whether it posts: Radiant does when the
  application gave no `onSubmit`, with the engine's CSRF field in the form.

## Outcomes

Every command returns one string of `FormRuntimeOutcome`; `NavigationOutcome` and `SubmitOutcome` are subsets.

```ts
type FormRuntimeOutcome = 'moved' | 'submitted' | 'failed' | 'invalid' | 'overtaken' | 'refused' | 'busy' | 'cancelled';
type NavigationOutcome = Extract<
	FormRuntimeOutcome,
	'moved' | 'failed' | 'invalid' | 'overtaken' | 'refused' | 'busy' | 'cancelled'
>;
type SubmitOutcome = Extract<
	FormRuntimeOutcome,
	'moved' | 'submitted' | 'failed' | 'invalid' | 'overtaken' | 'refused' | 'busy' | 'cancelled'
>;
```

| Outcome     | Meaning                                                                                                                                                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moved`     | The current step changed.                                                                                                                                                                                                                                                                               |
| `submitted` | A submission ran and its actions and `onSubmit` succeeded.                                                                                                                                                                                                                                              |
| `failed`    | A submission ran and failed, or a step check in `next`/`goTo` could not run (only logged: it records no failure): for a submission an action stopped it, `onSubmit` rejected, a trigger failed or validation could not run. The reason is in `snapshot.submission.failures`, never in the return value. |
| `invalid`   | Validation found errors, which are shown and focused.                                                                                                                                                                                                                                                   |
| `overtaken` | An edit or a row move outran the check, so there is no verdict: nothing is shown, focused or counted.                                                                                                                                                                                                   |
| `refused`   | There was nowhere to go: the last active step, an unknown or skipped step, the current step, or a step not reachable in `linear` navigation.                                                                                                                                                            |
| `busy`      | Another command was running.                                                                                                                                                                                                                                                                            |
| `cancelled` | A reset, an unmount or the `signal` of a submit revoked the command. What it had already done stays done: a step change may be published, and a submission cut by an unmount may have run its actions or `onSubmit`.                                                                                    |

## Snapshot

```ts
interface FormRuntimeSnapshot {
	submission: {
		status: 'idle' | 'validating' | 'submitting' | 'success' | 'error';
		failures: FormSubmissionIssue[];
		submitCount: number;
	};
	current: string;
	navigating: boolean;
	steps: FormStepState[]; // every step in config order
}
interface FormStepState {
	id: string;
	title?: string; // the step config's title, as authored; set for every step of a validated config
	skipped: boolean;
	visited: boolean;
	complete: boolean;
	invalid: boolean;
	reachable: boolean;
}
```

`getSnapshot()` keeps its identity while nothing it reports changed, even when the values did, so it is safe in
`useSyncExternalStore`. `failures` are issues (`callbackFailed`, `triggerFailed`, `actionFailed`,
`validationFailed`, `valueMismatch`), so the form's one formatter words them. An `onSubmit` that rejects after its
`setServerErrors` gave the form itself (`FORM_ROOT`) an issue fails with those issues instead of `callbackFailed`:
each keeps its `type`, `params` and `message` (a Problem Details `type` and `detail`, through `fromProblemDetails`),
so the `submission-alert` shows the server's words and a formatter can word them by `type`. `submitCount` counts submissions that passed or
failed validation: a Next is not one, and neither is a validation that could not run or one an edit outran.
`steps` holds every step in config order with its `id` and `title` from the config, and `reachable` says whether `goTo` can move there (a step before the current one, or after it when the form is `free` or the step was visited); only `visited` and `complete` are stored, by step id, and `skipped`
(the step's constraints hide it) and `invalid` (an error at one of its fields) are derived from the container,
so they cannot go stale.

## Rules

- **Listeners.** A `subscribe` listener, an `onChange` or a listener of the container that throws is logged and stops nothing: the other
  listeners hear the change, the command ends and a check waiting for a derived answer settles. Neither is awaited, so the
  rejection of an async one is the application's; the runtime awaits `onSubmit`, `onAction` and `onActionResults`.
- **One lock.** Navigation and submission share it, so Next and submit cannot interleave. `begin` is
  synchronous: a second command in the same tick is `busy`.
- **Reset.** The container snapshot's `generation` goes up on every reset. When it changes the runtime revokes
  the command in flight (`cancelled`), returns the submission to `{ idle, [], 0 }` and the steps to the first,
  and fires no step trigger, and fires `form_reset` once, from the one place that sees every reset, with the first step's actions and the new trigger signal the reset installed. A reset is not a `form_change`: the values it changed reach `onChange` and no action. A submission whose values were already captured is committed: its lifecycle runs to its end and its outcome (`success` or `error`, `submitCount` 1) is published after the reset, so a `reset` action on `form_submit_success` does not keep `form_submit_complete` from running; only the native post and landing on errors are skipped. So an action's `form.reset`, `useFormContext().reset` and a native reset button all
  reset everything.
- **Mount.** `mount()` dispatches `form_mount` once per runtime: an unmount that aborted it before it settled (React's StrictMode, a Radiant DOM move) puts back the actions the dispatcher reported as `skipped` (never started) or `cancelled` (threw an `AbortError`), so the next mount dispatches those again and no other: an action whose handler returned is never repeated, however late the abort was processed, and neither is a `form_mount` that settled. It also watches the container's `values`: a new
  values tree is a change (`form_change`, with the dotted paths whose value changed in `changed`, which the runtime compares itself, and `onChange`; a reset reaches only `onChange`, which gets the values the container holds when it is called, so an edit that a `form_change` action discarded by resetting at once is never reported), an error, a touch or a validation result never is. The
  baseline is the server snapshot, so a value written before the effect ran is still reported. `form_change` waits until `form_mount` settled, as a store waits for its rehydration, so a draft restored on `form_mount` is read before `auto_save` writes over it: the baseline stays where it was meanwhile, and once `form_mount` settled one `form_change` reports every path that changed since (a form with no `form_mount` among its actions and the mount step's does not wait; one that never settles holds `form_change` for good; a cut `form_mount` keeps the wait until its retry settled; a form removed for good before then reports nothing to `form_change`). The cleanup fires `form_unmount` once per unmount, after it started the pending debounced runs, which it does not abort, and before it aborts the triggers in flight, with no signal to abort and no result reported, and it stops
  the watch and revokes the command in flight; the actions of `form_mount`, `form_change` and the step triggers get an abort signal that an unmount or a reset aborts (`ActionDispatchInput.signal`), so the sequence stops and no `onActionResults` follows; the submission lifecycle's signal is aborted by an unmount only. A debounced run (`debounce` on a trigger item of `form_change`, `field_focus` or `field_commit`) waits for quiet with the dispatcher's timer: the runtime flushes it before `step_leave`, before `form_submit_start` and on unmount (it starts the run and does not await it, so a slow save never blocks the step or the submit, and the entry's lane keeps the order), cancels it on a reset, and routes its result to `onActionResults` under its trigger. For `form_change` it merges the `changed` paths of the updates of its wait, and those of the earlier run it replaced before that run finished, with the dispatcher's `mergeContext`. `step` triggers and `form_mount` do nothing before `mount()`, and the runtime watches the container only while mounted. Mounting again is allowed (React's strict effects do).
- **Field events.** While mounted, `mount()` listens to `container.subscribeFieldEvents` and turns a `focus` into `field_focus` and a `commit` into `field_commit`, for the actions of the form and of the step of the visit (see below), with `field` on the context (`{ path, value, previous, valid, source }`, `valid` being `undefined` on `field_focus`) and the field path as the lane. A commit dispatches once `container.checkValidity([path])` has answered (so `field.valid` is known, whatever the validation mode, with nothing recorded or shown; the check runs the field's rules once more, so an asynchronous rule is called again and a debounced rule's delay applies, and it is skipped when no entry answers the field); a newer commit of the same field, a reset or an unmount drops the wait. A commit whose value the field no longer holds when it is published (a subscriber of the container wrote another while the blur was delivered) is not checked: its `valid` is `false`, like that of a check whose rules could not run, and no `validity` of `'valid'` or `'invalid'` runs for it. `fields` is applied through `accept`, before the check and before any timer. A commit ends the pending or queued debounced run of each entry that answers its field as it arrives (`accept` answering `'supersede'`), without waiting for the check, so the value it replaced is not saved while the new one is being checked, nor when it turns out not to be valid; `validity` is applied after the check, through `accept` again. The step actions that answer are those of the step that was current when the visit began (recorded at the `focus`), not the current one, so a field that a step change unmounts commits to its own step and a path that two steps hold answers with the step the user was in. A renderer that never reports focus to the container fires no field trigger.
- **`next()`** syncs the host, validates the current step's fields, and on failure focuses the step's errors
  and returns `invalid`. On success it marks the step complete and moves to the next active step. On the last
  active step it returns `refused`. It never marks the form submitted. An overtaken check stays put without
  focusing. A rule that could not run is logged and ends `failed`, as it does in a submission.
- **`back()`** never validates.
- **`goTo(id)`** refuses an unknown, skipped or current step. Going back is always allowed. Going forward follows
  the config's `navigation`: `linear` (default) needs the target to be visited and validates the current step
  and every active step in between, landing on the first that fails; `free` reaches any active step without
  validating.
- **`submit()`** takes an optional `signal`. Aborting it gives up the command that call started, and the call ends `cancelled` at once, without waiting for its rules, step actions, a derived default or bound options, with its check recording nothing; another command runs on, a `busy` call gives up
  nothing, and a submission whose actions started runs to its end. A signal aborted already starts nothing.
- **`submit()`** before the last active step acts as `next()`. On the last active step it runs
  `container.submit()` (every active step takes part), then the actions, then `onSubmit`. On `invalid` it moves
  to the first active step with an error, firing the step triggers, and focuses that step's error paths; an
  error at `FORM_ROOT` alone stays put. After `onSubmit`, a server error on another step moves there by the
  same rule. When the form's view is a single-step recipe (such as `card`, `split-screen` or `hero-background`), every
  step is on one page: `submit()` submits from any step, every trigger runs the form's actions and those of
  every active step, and on `invalid` it focuses the error paths of every step without moving. A form with no view
  walks its steps one at a time like a wizard, and its renderers paint only the current step (`isOnePage`). A submit that ends before `submitting` (errors found, validation that could not run, values that do not match the form's schemas) fires `form_submit_invalid` with the failing paths in `invalid`, at the moment the submission status changes (before the runtime lands on the first error, so a reset during the landing cannot leave the trigger and Radiant's event disagreeing), without waiting for it; a refused Next, jump or submit on an earlier step fires `step_invalid` the same way. Radiant derives `se-action-submit-invalid` from the same status changes.
- **Step triggers** fire `step_leave` before a change and `step_change`, `step_enter` after it, only when the
  current step changes. They cannot block a move; their failures go to `onActionResults`.
- **Skipped steps.** A step's `show` / `hide` constraints skip it: passed over by `next` and `back`, refused by
  `goTo`, left out of validation and of the submitted values (their values are kept). If the current step
  becomes skipped the runtime moves back to the nearest active step before it, and never forward without
  validating.

The pure part of the step model (`startProgress`, `moveProgress`, `deriveStepStates`, `stepAfter`,
`stepBefore`, `stepsWithErrors`) is in [`engine/step-machine.ts`](../engine/step-machine.ts); the submit
sequence (`form_submit_start`, the submit actions, `onSubmit`, then `form_submit_success` or `form_submit_error`,
then `form_submit_complete`) is [`submission-lifecycle.ts`](./submission-lifecycle.ts), internal to the runtime; the start values are [`start-values.ts`](./start-values.ts), and the open visit a new config keeps is [`carry-visit.ts`](./carry-visit.ts).
