# Form Actions

Form actions connect form lifecycle events to side effects. The forms package
provides typed registrations for common actions and uses the generic execution
engine from [@schema-engine/actions](../../../actions).

Runtime diagnostics are plain `console` messages tagged `[schema-engine/forms]`. They never carry
field values, submissions, saved drafts or analytics event data. See "Logging" in [CONTEXT.md](../../../../CONTEXT.md).

## Built-in registrations

Import runtime-neutral registrations from `@schema-engine/forms` and browser
registrations from `@schema-engine/forms/browser`. Passing a registration to
`createFormEngine({ actions })` adds its `$type` to that engine's action config types.

```typescript
import { NotificationActionRegistration, SubmitActionRegistration, createFormEngine } from '@schema-engine/forms';
import {
	AutoSaveActionRegistration,
	ResetActionRegistration,
	GTMActionRegistration,
} from '@schema-engine/forms/browser';

const engine = createFormEngine({
	actions: [
		SubmitActionRegistration,
		ResetActionRegistration,
		NotificationActionRegistration,
		AutoSaveActionRegistration,
		GTMActionRegistration,
	],
});
```

Declare action instances in the `actions` of the form configuration, or of a step:

```typescript
const actions = [
	{
		id: 'submit-form',
		$type: 'submit',
		endpoint: '/api/submit',
		method: 'POST',
	},
	{
		id: 'show-success',
		$type: 'show_notification',
		message: 'Thank you for your submission.',
		variant: 'success',
		triggers: ['form_submit_success'],
	},
];
```

An action runs when one of its `triggers` names the current event: an item is a trigger name or an object
`{ trigger, ...options }`, and a name is shorthand for the object without options. `triggers.ts` defines which options each
trigger takes (`FormActionTriggerOptions`: `form_change`, `field_focus` and `field_commit` take `debounce` and `fields`, and `field_commit` takes `validity`), for both validation and the JSON Schema
export, and an option a trigger does not take is a validation issue at that option (`['actions', 0, 'triggers', 1, 'debounce']`). When an action
does not declare `triggers`, its parsed entry carries the registration's
`metadata.defaultTriggers`, checked and normalized like its own, and the dispatcher reads only the entry.

## Action triggers

The forms action trigger type contains these events:

| Trigger                | When it runs                                                                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `form_mount`           | The runtime mounts, once per runtime; an unmount that aborted it before it settled lets the next mount run again the actions it kept from starting or cancelled, and no other |
| `form_unmount`         | The runtime unmounts, once per unmount, fire and forget                                                                                                                       |
| `form_change`          | The form's values change, a reset aside                                                                                                                                       |
| `field_focus`          | The user, or the form itself, moved into a field: once per visit                                                                                                              |
| `field_commit`         | The user left a field whose value differs from its value on arrival                                                                                                           |
| `form_reset`           | The form was reset                                                                                                                                                            |
| `form_submit`          | The submit actions run                                                                                                                                                        |
| `form_submit_invalid`  | A submit was refused before it started                                                                                                                                        |
| `form_submit_start`    | Submission begins after validation                                                                                                                                            |
| `form_submit_success`  | Submission completes successfully                                                                                                                                             |
| `form_submit_error`    | Submission fails                                                                                                                                                              |
| `form_submit_complete` | Submission finishes with either result                                                                                                                                        |
| `step_change`          | The current step changes                                                                                                                                                      |
| `step_enter`           | A step becomes the current step                                                                                                                                               |
| `step_leave`           | The current step is about to change                                                                                                                                           |
| `step_invalid`         | Validation refused a move forward                                                                                                                                             |

`form_unmount` runs after the pending debounced runs were started and before the unmount aborts the triggers in flight. The unmount does not abort the runs it started, so an entry that debounces `form_change` saves what is left without a `form_unmount` item. Its actions get a signal the unmount does not abort, nothing waits for them and their results are not reported; `keepalive` and `sendBeacon` matter only when the page itself unloads, which is not an unmount. It also fires for React's StrictMode unmount in development and for a DOM move of a Radiant form in production, so it does not prove the form is gone. `form_mount` is dispatched once per runtime: when an unmount aborts it before it settled, the next mount dispatches again the actions that never started or were cancelled with an `AbortError`, and never one whose handler returned.

`form_change` waits until the `form_mount` actions of the runtime have settled, as a store waits for its rehydration, so an action that restores a draft on `form_mount` reads it before `auto_save` can write over it. A change made meanwhile is not lost: once `form_mount` settled, one `form_change` reports every path that changed since, with the values current then, and a debounced entry waits for quiet from there. A form whose actions, and those of the step it mounts on, include no `form_mount` does not wait. The change is reported to the `form_change` actions of the step current when the wait ends. Every `form_mount` action holds the wait, so keep them short and give a remote load a timeout: one that never settles stops `form_change` for the life of the form. A `form_mount` cut by an unmount keeps the wait until its retry on a later mount settled, and a form removed for good before then reports nothing to `form_change`, so the draft it was restoring stays as it was. `form_change` is not fired by a reset, which fires `form_reset` once instead (the `onChange` callback still reports it). The `form_change` context carries `changed`, the dotted paths the update changed (an array is listed itself when its row count changes, an object added or removed as a whole as itself, `address`, and a key added or removed in an object that exists before and after as its own leaf path, `address.line2`), merged across a `debounce` window and across the earlier runs a newer run replaced before they finished.

`errors` and `dirty` are plain records keyed by dotted path, as the container's snapshot hands them out, so a path that is not in the map but is named like a method of `Object.prototype` (`toString`, `valueOf` and `hasOwnProperty` are legal field names) reads that method: read a path by its own key, `Object.hasOwn(context.errors, path)` and `context.dirty?.[path] === true`. Every context the runtime builds carries `dirty` (a hand-built context may leave it out), the snapshot's flat map of the fields whose value differs from the defaults, `true` at each dotted path (an array's own mark means its row count changed, and its rows are compared by index). It answers whether a field holds something other than its default, not who put it there: a value an action wrote with `form.setValue` is dirty like one the user typed, a field put back to its default is not, and `form.reset` clears every mark. The context is built once for the dispatch of a trigger and shared by every action of it, so a write an action makes shows to the actions of the next trigger and not to the others of its own: on a submission `form_submit` sees the writes of `form_submit_start`, and `form_submit_success` those of `form_submit`. On `form_submit_start` and `form_submit`, `formData` holds the values being submitted while `dirty` is the live form state, so a `setValue` of an earlier trigger shows in `dirty` and not in `formData`.

`field_focus` and `field_commit` are fired by the runtime for the whole form from the container's field events, never attached to an element, and carry `context.field`: `{ path, value, previous, valid, source }`. `previous` is the value when the user arrived (on `field_focus`, `value` itself), `source` is `'user'` or `'program'` (focus the form moved itself), and `valid` is whether the committed value passes the field's rules, `undefined` on focus: the dispatch waits for a rule still pending at the commit, through the silent `container.checkValidity([path])`, and a newer commit of the same field, a reset or an unmount ends the wait. A commit that is not checked, because its rules could not run or the field no longer holds its value when it is published (a subscriber of the container wrote another while the blur was delivered), has `valid: false`, and no `validity` of `'valid'` or `'invalid'` runs for it. The lane of their runs is the field path, and the actions that answer are those of the form and of the step that was current when the visit began, so a field that Next unmounts commits to its own step. `fields` (dotted paths, `*` for a row index; a path matches when it and the pattern agree over the shorter of the two, so the field, what is below it and the paths that hold it match) limits `field_focus`, `field_commit` and `form_change` (by its `changed` paths), through the dispatcher's `accept`, before any timer, so an edit outside `fields` neither resets a `debounce` nor replaces a matching run. A commit ends the pending debounced run of each entry that answers its field as it arrives, before its check, so the value it replaced is never saved; `validity` then limits `field_commit` to a value that is valid (`'valid'`) or invalid (`'invalid'`).

A debounced run (`debounce` on a trigger item) waits for quiet in its lane. The runtime starts the pending ones before `step_leave`, before `form_submit_start` and on unmount, without waiting for them, drops them on a reset, and reports a debounced run's result to `onActionResults` under its trigger when it ends.

`form_submit_invalid` (validation found errors, could not run, or the values do not match the form) and `step_invalid` (Next, a jump or submit on a step that is not the last was refused) carry the failing paths in `context.invalid`; no `form_submit_start` follows a refused submit. Radiant's `se-action-submit-invalid` event is fired on the same outcomes as `form_submit_invalid`.

Actions execute sequentially in the order provided to the dispatcher, except that an inner array is a parallel group. The runtime dispatches the form's `actions` and then the current step's `actions` (an `id` is unique in that list, and `validateForm` refuses a repeat as `registry/duplicate-identity` at the later entry's `id`), so a step's
`step_enter` action runs on entering that step and its `step_leave` action on leaving it. A form whose view is a
single-step recipe (`actionsFor`) dispatches the form's `actions`, then those of every active step, on every trigger.
The first step is current on mount, so its `step_enter` runs only when the user returns to it.
Completing the last step is a submission: use `form_submit_success`, not `step_leave`.

The step triggers fire in the order `step_leave`, `step_change`, `step_enter`, and only when the current step
changes: by Next, Back or a jump, by the move to the first step with an error after a failed or server-rejected
submission, and by the move off a step that became skipped. A reset fires none. A step action cannot block a
move, since the step's validation is the guard; its failure is reported through `onActionResults`. The submit
sequence runs `form_submit_start`, the submit actions (`form_submit`), `onSubmit`, then `form_submit_success` or
`form_submit_error`, then `form_submit_complete`.

## Plugin factories

Factories return action registrations with configurable handlers. Register the
returned value in `createFormEngine({ actions })`.

### `context.fetch`

Every action context carries `fetch`, the engine's request function with its [CSRF policy](../csrf/README.md)
applied. Use it for any request an action makes: a same-origin unsafe request then carries the token, and a custom
action never has to remember it. `formSubmitPlugin` uses it unless `request` is set.

### `formSubmitPlugin`

```typescript
import { formSubmitPlugin } from '@schema-engine/forms';

const submit = formSubmitPlugin({
	request: (url, options) => fetch(url, options),
	transformData: (data, context) => ({
		...data,
		formId: context.formId,
	}),
	onSuccess: (data, context) => recordSubmission(context.formId, data),
	onError: (error, context) => reportSubmissionFailure(context.formId, error),
});
```

The submit action accepts `endpoint`, `method` (`POST`, `PUT`, or `PATCH`),
optional `successMessage`, `errorMessage`, `redirectUrl`, and `triggers`.
Submission data is sent as `FormData` in the form's one wire format, `formDataEntries`, the one the Forms Radiant
native post sends. It cannot carry `null` or an empty list or object, so such a cleared value reaches the server as a
missing name, like an untouched one. A server reads a native post back with `formDataValues(engine, config, formData)`, its inverse. The body also carries the context's `metadata` as `__metadata.stepStartTime` (when the
current step became current), `__metadata.stepTime` (milliseconds on that step), `__metadata.totalFormTime` and
`__metadata.userInteractions`: names starting with `__` are the engine's, so no field
takes them. On a 2xx response, `onSuccess` and the result's `data` get the parsed body when its
content type is JSON (`application/json` or a `+json` type), its text otherwise, and `undefined` when there is no
body. A failed response's message is its JSON body's `error`, `message` or `detail` (RFC 9457 Problem Details), which
outranks the action's `errorMessage`; without one it is `errorMessage`, else the HTTP status (or a network error's
message).

### `formResetPlugin`

```typescript
import { formResetPlugin } from '@schema-engine/forms';

const reset = formResetPlugin({
	storage: draftStorage,
	confirm: askForResetConfirmation,
	onReset: (context) => recordReset(context.formId),
});
```

The reset action accepts `confirmMessage` and `triggers`. It resets the form to its defaults, the one reset the container has. `confirmMessage` needs the `confirm` function of the registration (`createBrowserActionRegistrations` passes `window.confirm`): a `formResetPlugin({ storage })` without one refuses `confirmMessage` at parse, at that key, and does not cancel a reset for a user who was never asked.
The factory requires an `AutoSaveStorage` port and removes the form's draft at `autosave_<formId>`, or at the key of its
`getStorageKey(formId)`, which must be the function the `autoSavePlugin` of the form uses (`createBrowserActionRegistrations`
passes one to both). It also accepts `clearDraft`, which replaces the removal, and `resetForm` handlers. Operations on one key of a storage run in order,
so a save still writing, or still waiting for `shouldSave`, when the reset removes the draft ends first, and a storage that
ignores the `AbortSignal` of its `save` cannot write the draft back after the reset. A save whose signal aborted while it
waited for the operations before it or for `shouldSave` writes nothing.

### `notificationPlugin`

```typescript
import { notificationPlugin } from '@schema-engine/forms';

const notifications = notificationPlugin({
	onSuccess: (message, context) => showNotice('success', context.formId, message),
	onError: (message, context) => showNotice('error', context.formId, message),
	onWarning: (message, context) => showNotice('warning', context.formId, message),
	onInfo: (message, context) => showNotice('info', context.formId, message),
	onNotification: (message, variant, context) => showNotice(variant, context.formId, message),
});
```

The notification action accepts `message`, `variant` (`success`, `error`,
`warning`, or `info`), `duration`, and `triggers`.

### `autoSavePlugin`

```typescript
import { autoSavePlugin } from '@schema-engine/forms';

const autoSave = autoSavePlugin({
	storage: appDraftStorage,
	getStorageKey: (formId) => `form:${formId}`,
	onSave: (data, context) => recordDraft(context.formId, data),
	onError: (error, context) => reportDraftFailure(context.formId, error),
});
```

The auto-save action accepts `includeSensitive` and `triggers` (a leftover `storageKey` is ignored). A form has one draft, at `autosave_<formId>` (`getAutoSaveDraftStorageKey(formId)`, for code that reads the draft itself) or at the key of `getStorageKey(formId)`. Code that restores the draft reads it with `loadDraft(storage, key)`, given the same storage object (`localStorageAutoSaveStorage` from `/browser` when `createBrowserActionRegistrations` got none) and key, which waits for a save or a removal of the key still writing, and holds back a later save until the read is done. It answers `form_change` debounced by 800 ms, and `AutoSaveStorage.save(key, data, { signal })` receives the signal of the run, which aborts when a newer save supersedes it or the form is reset.
The factory requires an `AutoSaveStorage` port rather than choosing browser
storage. The draft never holds a value the form's config marks as secret: an
`input` with `inputType: 'password'` or any element with `sensitive: true`, at any
depth (a group, a dotted name, every row of a list), unless the entry sets
`includeSensitive: true`. The config decides, never the name of a field, so a
password named `pin` is left out and a field named `tokenCount` is saved. The
action reads the answer from `context.omitSensitive(values)`. A path two elements hold is secret when either is; a field filled by a derivation from a secret is stored unless it is marked too.

### `gtmPlugin`

```typescript
import { gtmPlugin } from '@schema-engine/forms';

const analytics = gtmPlugin({
	tracker: { push: pushAnalyticsEvent },
	onPush: (eventName, eventData, context) => recordAnalyticsEvent(context.formId, eventName, eventData),
});
```

The GTM action accepts `eventName`, `eventData`, `includeFormData`, and
`triggers`. Set `includeFormData` to `true` to include all fields or to an
array of field names to select specific values; a dotted name (`address.street`) is a path into the nested values,
and the value is keyed by the name as written. Either way a value the config marks as secret (a
password input or `sensitive: true`) is never sent. The factory requires a tracker
port; the browser data-layer tracker is available from
`@schema-engine/forms/browser`.

## Custom actions

Use `BuilderActionRegistration` to create a form-specific action. The schema
uses Zod Mini in this example; any Standard Schema implementation is valid.

```typescript
import * as z from 'zod/mini';
import type { BuilderActionConfig, BuilderActionRuntimeContext, BuilderActionRegistration } from '@schema-engine/forms';

const ActionSchema = z.object({ message: z.string() });

type Action = BuilderActionConfig<'log_message', typeof ActionSchema>;

const logMessage: BuilderActionRegistration<'log_message', typeof ActionSchema> = {
	$type: 'log_message',
	schema: ActionSchema,
	metadata: {
		name: 'Log message',
		defaultTriggers: ['form_submit'],
	},
	execute: async (context: BuilderActionRuntimeContext<Action>) => {
		publishMessage(context.config.message, context.formId);
		return { success: true, shouldContinue: true };
	},
};
```

The execution context contains the parsed action `config`, the current form
state, and the triggering event. See [@schema-engine/actions](../../../actions)
for the generic registration and execution contracts.

Factory callbacks receive their concrete action configuration in `context.config`.
Payload maps use `Record<string, unknown>`; submit response data stays `unknown`
until a callback narrows it. Submit request adapters accept `RequestInit`.
Register `logMessage` in `createFormEngine({ actions: [logMessage] })` to add its
configuration type to that engine; no global namespace augmentation is needed.

Form action results use `ActionExecutionResult` from `@schema-engine/forms`, which
extends the generic action result with an optional `redirectUrl`. Once the whole submission succeeded (every submit
action and `onSubmit`), the runtime calls its `navigate` option once with the `redirectUrl` of the last successful
submit result that set one. `navigate` defaults to `location.assign` where there is a `location` and does nothing on
a server, and a renderer passes its own: React's `navigate` prop, Radiant's `FormRenderer` `navigate` prop. A redirect
replaces the native post of a Radiant form with `action`.
The form runtime, which both renderers use, executes actions through `ActionDispatcher` from `@schema-engine/actions`; the actions of a validated form are already parsed, as `parseActions` returns them. See the [actions package](https://schema-engine.com/docs/actions/sequences-and-cancellation) for cancellation and result semantics.
