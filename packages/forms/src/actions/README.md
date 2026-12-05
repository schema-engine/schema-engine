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

Declare action instances in the form configuration:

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

const formConfig = { id: 'contact', steps: [], actions };
```

An action runs when its `triggers` contains the current event. When an action
does not declare `triggers`, the dispatcher uses the registration's
`metadata.defaultTriggers`.

## Action triggers

The forms action trigger type contains these events:

| Trigger                | When it runs                           |
| ---------------------- | -------------------------------------- |
| `form_mount`           | The runtime mounts, once               |
| `form_change`          | The form's values change               |
| `form_submit`          | The submit actions run                 |
| `form_submit_start`    | Submission begins after validation     |
| `form_submit_success`  | Submission completes successfully      |
| `form_submit_error`    | Submission fails                       |
| `form_submit_complete` | Submission finishes with either result |
| `step_change`          | The current step changes               |
| `step_enter`           | A step becomes the current step        |
| `step_leave`           | The current step is about to change    |

Actions execute sequentially in the order provided to the dispatcher, except that an inner array is a parallel group. The runtime dispatches the form's `actions` and then the current step's `actions`, so a step's
`step_enter` action runs on entering that step and its `step_leave` action on leaving it.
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
missing name, like an untouched one. The body also carries the context's `metadata` as `__metadata.stepStartTime`,
`__metadata.totalFormTime` and `__metadata.userInteractions`: names starting with `__` are the engine's, so no field
takes them. On a 2xx response, `onSuccess` and the result's `data` get the parsed body when its
content type is JSON (`application/json` or a `+json` type), its text otherwise, and `undefined` when there is no
body. A failed response's message is its JSON body's `error`, `message` or `detail` (RFC 9457 Problem Details), else
the HTTP status.

### `formResetPlugin`

```typescript
import { formResetPlugin } from '@schema-engine/forms';

const reset = formResetPlugin({
	storage: draftStorage,
	confirm: askForResetConfirmation,
	onReset: (context) => recordReset(context.formId),
});
```

The reset action accepts `confirmMessage`, `resetToDefaults`, and `triggers`.
The factory requires an `AutoSaveStorage` port and removes the form's default
auto-save key. It also accepts `clearDraft` and `resetForm` handlers.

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
	getStorageKey: (context) => `form:${context.formId}`,
	onSave: (data, context) => recordDraft(context.formId, data),
	onError: (error, context) => reportDraftFailure(context.formId, error),
});
```

The auto-save action accepts `storageKey`, `includeSensitive`, and `triggers`.
The factory requires an `AutoSaveStorage` port rather than choosing browser
storage. By default, password, secret, and token fields are excluded from saved
data.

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
and the value is keyed by the name as written. The factory requires a tracker
port; the browser data-layer tracker is available from
`@schema-engine/forms/browser`.

## Custom action plugins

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

Plugin callbacks receive their concrete action configuration in `context.config`.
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
Both renderers execute actions through `ActionDispatcher.dispatch` or `dispatchSync` from `@schema-engine/actions`; the actions of a validated form are already parsed, as `parseActions` returns them. See the [actions package](https://schema-engine.com/docs/actions/sequences-and-cancellation) for cancellation and result semantics.
