# Actions in a form

Code that runs on a form event. The runtime runs a form's actions with the dispatcher of `@schema-engine/actions` (`actions.md`), which owns sequences, parallel groups, cancellation and results. The runtime and the submission sequence are in `forms.md` and `forms-submission.md`.

## An action

An action is a registration, `{ $type, schema, metadata, execute }`, written with `defineAction<BuilderActionBaseContext, FormActionTrigger>()` (`actions.md` explains `defineAction`), and an instance in the config, `{ $type, id, ...config, triggers? }`. `schema` is any Standard Schema and describes the action's own arguments: the engine checks `id`, `$type`, `enabled` and `triggers` (a form trigger name) itself, so a schema never lists them. `metadata.defaultTriggers` says when it runs unless the instance sets its own `triggers`. `execute` receives the form's context, with the instance as `config`, and returns `{ success, message?, error?, data?, shouldContinue? }`; `shouldContinue: false` stops the sequence. Register it in `createFormEngine({ actions })`. The engine checks the `actions` of a form and of a step against the registered schemas when it validates the form (`defineForm`, `validateForm`): a bad action is a config issue whose path is the owner's `actions`, the index of the entry (and of the member, in a group), then the path the action's schema reported, and only checked actions reach the dispatcher.

```ts title="forms/notify-action.ts"
import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import { createFormEngine, type BuilderActionBaseContext, type FormActionTrigger } from '@schema-engine/forms';
import { textRegistration } from './engine';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

interface NotifyConfig extends ActionConfigBase<'notify'> {
	channel: string;
}

export const notifyAction = defineFormAction<NotifyConfig>({
	$type: 'notify',
	schema: z.object({ channel: z.string() }),
	metadata: { name: 'Notify', defaultTriggers: ['form_submit'] },
	execute: async ({ config, formData, fetch }) => {
		const response = await fetch('/api/notify', {
			method: 'POST',
			body: JSON.stringify({ channel: config.channel, formData }),
		});
		return response.ok ? { success: true } : { success: false, error: `Notify failed with ${response.status}` };
	},
});

export const notifyEngine = createFormEngine({ elements: [textRegistration], actions: [notifyAction] });

export const notifyForm = notifyEngine.defineForm({
	id: 'notify',
	steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'text', name: 'email' }] }],
	actions: [{ $type: 'notify', id: 'notify-ops', channel: 'ops' }],
});
```

## Built-in actions

The package ships five actions; none is registered until you pass it to `createFormEngine({ actions })`. Each `...Plugin(config)` builds a registration over the ports and callbacks you give it, and a ready registration is exported beside it.

| `$type`             | Ready registration                           | Plugin and its config                                                                                     | Instance keys (default)                                                                           | Runs by default on                         |
| ------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `submit`            | `SubmitActionRegistration`                   | `formSubmitPlugin`: `request`, `transformData`, `onSuccess`, `onError`                                    | `endpoint`, `method` (`POST`; or `PUT`, `PATCH`), `successMessage`, `errorMessage`, `redirectUrl` | `form_submit`                              |
| `show_notification` | `NotificationActionRegistration`             | `notificationPlugin`: `onSuccess`, `onError`, `onWarning`, `onInfo`, `onNotification`                     | `message`, `variant` (`info`; or `success`, `error`, `warning`), `duration` (3000)                | `form_submit_success`, `form_submit_error` |
| `auto_save`         | `AutoSaveActionRegistration` from `/browser` | `autoSavePlugin`: `storage` (required), `shouldSave`, `onSave`, `onError`, `getStorageKey`                | `includeSensitive` (`false`)                                                                      | `form_change`, debounced by 800 ms         |
| `reset`             | `ResetActionRegistration` from `/browser`    | `formResetPlugin`: `storage` (required), `confirm`, `getStorageKey`, `clearDraft`, `resetForm`, `onReset` | `confirmMessage` (only with `confirm`)                                                            | `form_submit_success`                      |
| `gtm_event`         | `GTMActionRegistration` from `/browser`      | `gtmPlugin`: `tracker` (required, any object with `push(eventName, eventData)`), `onPush`, `onError`      | `eventName`, `eventData`, `includeFormData`                                                       | `form_submit`, `form_submit_success`       |

The plugins and the first two registrations come from `@schema-engine/forms`. The three in `@schema-engine/forms/browser` are built over `localStorage`, `window.confirm` and the shared consent tool, and auto-save writes only while consent is granted; `createBrowserActionRegistrations({ storage?, consent?, confirm?, getStorageKey? })` builds the same three over ports you inject, for a test or a host with its own policy. A form has one draft, at `autosave_<formId>` (`getAutoSaveDraftStorageKey(formId)` returns it, for code that reads the draft itself, such as a restore on `form_mount`, which reads it with `loadDraft(storage, key)`, given the storage `autoSavePlugin` was given (`localStorageAutoSaveStorage` from `/browser` for `createBrowserActionRegistrations` without one), so a save or reset of the key still writing finishes first); a different key is `getStorageKey(formId)` on both `autoSavePlugin` and `formResetPlugin` (the factory passes its one to both), never an option of the entry, and `clearDraft(formId)` replaces the reset's removal. The same entry holds those ports:

- `submit` sends the values as `FormData` in the `formDataEntries` format (see `forms.md`), with the context's `metadata` under the engine-reserved `__metadata`, and a 2xx answer is a success whatever its body: `data` is the JSON when the content type says so, the text otherwise, `undefined` when there is none. `gtm_event`'s `includeFormData` names are paths: `address.street` reads the nested value.
- `GDPRConsent` is the consent tool over `localStorage`, and `createGDPRConsent(storage?)` builds one over another Web Storage. It stores consent only, with `hasConsent`, `grantConsent`, `revokeConsent`, `getConsent` and `needsConsentUpdate`; `revokeConsent` removes the drafts the storage ports over the same Web Storage wrote, and again after a save of theirs still writing.
- `localStorageAutoSaveStorage` is the `storage` port (`save`, `load`, `remove`) over `localStorage`, and `createLocalStorageAutoSaveStorage(storage)` builds one over another Web Storage. Both record each key they write, so `clearTrackedAutoSaveDrafts(storage)` removes every draft they saved and `removeTrackedAutoSaveDraftKey(storage, key)` removes one.
- `GTMTracker` pushes events to `window.dataLayer`.

`form_change` waits until the `form_mount` actions have settled (a form with no `form_mount` among its actions and the mount step's does not wait; one that never settles stops `form_change`, so give a remote load a timeout), then reports in one `form_change` every path that changed meanwhile, so a restore on `form_mount` reads the draft before `auto_save` writes over it; a form removed for good before then reports nothing to `form_change`. `form_change` means the values changed by something other than a reset, and its context carries `changed`, the dotted paths the update changed (an array is listed itself when its row count changes; an object added or removed as a whole is listed itself, `address`, and a key added or removed in an object that exists before and after as its own leaf path, `address.line2`; merged across a `debounce` window and across the earlier runs the run replaced before they finished); a reset fires `form_reset` once and no `form_change`, and a renderer's `onChange` still reports it. `form_submit_invalid` (a submit refused before it started) and `step_invalid` (a refused Next or jump) carry the failing paths in `context.invalid`. `form_mount` runs once per runtime, again, for the actions that never started or threw an `AbortError` only, when an unmount aborted it before it settled (StrictMode); `form_unmount` runs once per unmount, fire and forget, with a signal the unmount does not abort and no result reported, so a request it starts finishes after the form is gone (`keepalive` and `sendBeacon` matter only when the page itself unloads, which is not an unmount); the debounced runs it starts first are not aborted either, so an entry that debounces `form_change` needs no `form_unmount` item to save what is left; it also fires for StrictMode's development unmount and a Radiant DOM move, so it does not prove the form is gone. A result may add `redirectUrl`: once the whole submission succeeded, the runtime navigates to the one the last successful action returned. `field_focus` (the user, or the form itself, moved into a field: once per visit) and `field_commit` (the user left a field whose value differs from its value on arrival) are fired for the whole form from the container's field events and carry `context.field`, `{ path, value, previous, valid, source }`: `source` is `'user'` or `'program'`, `valid` is whether the committed value passes the field's rules once a pending rule settled (`undefined` on focus), and the lane of both is the field path. `FormActionTriggerSchema` validates a trigger name. An entry's `triggers` hold names or `{ trigger, ...options }` items, and an option a trigger does not take is a validation issue at that item. `form_change`, `field_focus` and `field_commit` take `debounce` (milliseconds, or `{ wait, maxWait }`), and `fields` (dotted paths, `*` for a row index, a path matches when it and the pattern agree over the shorter of the two: the field, what is below it and the paths that hold it; `form_change` matches by its `changed` paths), and `field_commit` takes `validity` (`'any'`, `'valid'` or `'invalid'`); `fields` is applied before any timer, so an edit outside `fields` never resets a debounce, and `validity` after a newer commit of the field ended the entry's armed debounce, so an invalid commit never leaves the earlier value to be saved. A debounced run waits for quiet, keeps only the newest, and starts before `step_leave`, before `form_submit_start` and on unmount, without blocking them; a reset drops it, and its result reaches `onActionResults`. The runs of one entry never overlap, so a slower earlier save cannot land after a newer one; `AutoSaveStorage.save` receives `{ signal }`.

## Triggers

`form_mount`, `form_unmount`, `form_change`, `field_focus`, `field_commit`, `form_reset`, `form_submit_invalid`, `form_submit_start`, `form_submit`, `form_submit_success`, `form_submit_error`, `form_submit_complete`, `step_leave`, `step_change`, `step_enter` and `step_invalid`. Form-level `actions` are dispatched on every trigger, and an action runs when the trigger is one of its own; a step's own `actions` are dispatched too while that step is current (a field trigger answers for the step that was current when the visit began, so a field that Next unmounts still commits to its own step, and a path two steps hold answers for the step the user was in). `actions` is a sequence: an inner array is a parallel group that starts together and joins before the next entry.

The step triggers fire only when the current step changes, and a reset fires none. Step and mount actions cannot block anything, and their failures reach `onActionResults`. The submit actions run after validation passed and before `onSubmit`. A submit action that fails with `shouldContinue: false` stops the ones after it and fails the submission. One that fails without it is reported and the rest still run, and `onSubmit` still runs.

## The context

The context carries the values (`formData`), the step (`stepId`, `currentStep`, `totalSteps`), `isValid` and `errors` by dotted path, `fetch` (the engine's, with the CSRF policy applied), an abort `signal` (observe it in a long handler, as `actions.md` explains) and `form`: `reset()`, `setValue(name, value)`, `getValue(name)`, `validate()` (resolving `{ outcome }`, as the container's does) and `checkValidity()` (a boolean). Use `context.fetch` for every request an action makes.
