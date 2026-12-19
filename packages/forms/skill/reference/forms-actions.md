# Actions in a form

Code that runs on a form event. The runtime runs a form's actions with the dispatcher of `@schema-engine/actions` (`actions.md`), which owns sequences, parallel groups, cancellation and results. The runtime and the submission sequence are in `forms.md` and `forms-submission.md`.

## An action

An action is a registration, `{ $type, schema, metadata, execute }`, written with `defineAction<BuilderActionBaseContext, FormActionTrigger>()` (`actions.md` explains `defineAction`), and an instance in the config, `{ $type, id, ...config, triggers? }`. `schema` is any Standard Schema and describes the action's own arguments: the engine checks `id`, `$type`, `enabled` and `triggers` (trigger items, below) itself, so a schema never lists them. `metadata.defaultTriggers` says when it runs unless the instance sets its own `triggers`. `execute` receives the form's context, with the instance as `config`, and returns `{ success, message?, error?, data?, shouldContinue? }`; `shouldContinue: false` stops the sequence. Register it in `createFormEngine({ actions })`. The engine checks the `actions` of a form and of a step against the registered schemas when it validates the form (`defineForm`, `validateForm`): a bad action is a config issue whose path is the owner's `actions`, the index of the entry (and of the member, in a group), then the path the action's schema reported, and only checked actions reach the dispatcher.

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

- A secret is decided by the config, never by a key name: an `input` with `inputType: 'password'`, or any element with `sensitive: true` (a key of every element), at any depth (group, dotted name, every row of a list; a marked group or list goes whole). `auto_save` does not store one unless its entry sets `includeSensitive: true`, `gtm_event` never sends one with `includeFormData`, and a custom action gets the same answer from `context.omitSensitive(values)`. A field named `token` or `password` that is not marked is saved. A field a derivation fills from a secret is not marked by that, so mark it too. `GTMTracker.push` sends the values it is given as they are.
- `submit` sends the values as `FormData` in the `formDataEntries` format (see `forms.md`), with the context's `metadata` under the engine-reserved `__metadata`, and a 2xx answer is a success whatever its body: `data` is the JSON when the content type says so, the text otherwise, `undefined` when there is none. `gtm_event`'s `includeFormData` names are paths: `address.street` reads the nested value.
- `GDPRConsent` is the consent tool over `localStorage`, and `createGDPRConsent(storage?)` builds one over another Web Storage. It stores consent only, with `hasConsent`, `grantConsent`, `revokeConsent`, `getConsent` and `needsConsentUpdate`; `revokeConsent` removes the drafts the storage ports over the same Web Storage wrote, and again after a save of theirs still writing.
- `localStorageAutoSaveStorage` is the `storage` port (`save`, `load`, `remove`) over `localStorage`, and `createLocalStorageAutoSaveStorage(storage)` builds one over another Web Storage. Both record each key they write, so `clearTrackedAutoSaveDrafts(storage)` removes every draft they saved and `removeTrackedAutoSaveDraftKey(storage, key)` removes one.
- `GTMTracker` pushes events to `window.dataLayer`.

## Triggers

A trigger names the form event that dispatches the actions. Form-level `actions` are dispatched on every trigger, and an entry runs when the trigger is one of its own; a step's own `actions` are dispatched too while that step is current, and on a form whose view is a single-step recipe those of every active step. `actions` is a sequence: an inner array is a parallel group that starts together and joins before the next entry. An `id` is unique in the list that is dispatched, the form's `actions` plus one step's (every step's on a single-step recipe): `validateForm` refuses a repeat as a `registry/duplicate-identity` issue at the later entry's `id`, naming the first, and the same `id` on two wizard steps is fine. `FormActionTriggerSchema` validates a trigger name.

- `form_mount`: once per runtime. When an unmount aborted it before it settled (StrictMode, a Radiant DOM move), the next mount runs again only the actions that never started or threw an `AbortError`.
- `form_unmount`: once per unmount, fire and forget. Its actions get a signal the unmount does not abort and their results are not reported, so a request they start finishes after the form is gone (`keepalive` and `sendBeacon` matter only when the page itself unloads, which is not an unmount). It also fires for StrictMode's development unmount and a Radiant DOM move, so it does not prove the form is gone.
- `form_change`: the values changed by something other than a reset. `context.changed` lists the dotted paths the update changed: an array itself when its row count changes, an object itself when it is added or removed as a whole (`address`), and a key added or removed in an object that exists before and after as its own path (`address.line2`). With `debounce` it merges the paths of the wait and of the earlier runs the run replaced before they finished. It waits until the `form_mount` actions settled, then reports in one `form_change` every path that changed meanwhile, so a restore on `form_mount` reads the draft before `auto_save` writes over it; a form whose actions, and those of the step it mounts on, include no `form_mount` does not wait, and one that never settles stops `form_change`, so give a remote load a timeout.
- `field_focus`: the user, or the form itself, moved into a field; once per field visit, however many controls the field has.
- `field_commit`: the user left a field whose value differs from its value at focus. A visit that ends where it began, and a value written by code, a reset or a row command, fire nothing.
- `form_reset`: the form was reset, whoever reset it; once, and never as a `form_change` (a renderer's `onChange` still reports the values it changed).
- `form_submit_invalid`: a submit refused before it started (errors, rules that could not run, or values that do not match what the form declares); `step_invalid`: a refused Next or jump. Both carry the failing paths in `context.invalid` and are not awaited.
- `form_submit_start`, `form_submit`, `form_submit_success`, `form_submit_error`, `form_submit_complete`: the submit lifecycle, in that order. The submit actions run after validation passed and before `onSubmit`. A submit action that fails with `shouldContinue: false` stops the ones after it and fails the submission; one that fails without it is reported and the rest, and `onSubmit`, still run. A result may add `redirectUrl`: once the whole submission succeeded, the runtime navigates to the one the last successful action returned.
- `step_leave`, `step_change`, `step_enter`: only when the current step changes, never for a reset. `step_leave` runs the actions of the step being left, the other two those of the step entered.

Step and mount actions cannot block anything, and their failures reach `onActionResults`. The field triggers are fired for the whole form from the container's field events, never attached to an element, and carry `context.field`, `{ path, value, previous, valid, source }` (`FormActionField`): `path` holds the row index (`contacts.1.email`), `previous` is the value at focus, `source` is `'user'` or `'program'` (focus the form moved: the first error after a failed submit, `setFocus`, a row just added), and `valid` is `undefined` on focus and, on commit, whether the committed value passes the field's rules, once a rule pending at the commit settled. The check runs the field's rules again, silently, only when an entry answers the field; a commit whose value the field no longer holds, or whose rules could not run, has `valid: false` and answers no entry with a `validity` of `'valid'` or `'invalid'`. A field trigger answers with the step that was current when the visit began, so a field that Next unmounts still commits to its own step's entries (while `context.stepId` names the step current when the entry runs, the one Next moved to), and its lane is the field path, so two fields never wait on each other.

## Trigger items

An entry's `triggers`, and a registration's `defaultTriggers`, hold trigger items: a name, or `{ trigger, ...options }`. An option a trigger does not take, is a config issue at that option (`actions[0] (save-email).triggers[0].debounce`), and a trigger listed twice in one entry is one at its second item.

| Option     | Triggers                                     | Value                                                                                                                                                      |
| ---------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `debounce` | `form_change`, `field_focus`, `field_commit` | Milliseconds, or `{ wait, maxWait }` (`maxWait` not below `wait`): wait for quiet and run only the newest; `maxWait` still runs at least that often.       |
| `fields`   | `form_change`, `field_focus`, `field_commit` | Dotted paths, `*` for a row index. A path matches when it and the pattern agree over the shorter of the two; `form_change` matches by its `changed` paths. |
| `validity` | `field_commit`                               | `'any'` (default), `'valid'` or `'invalid'`: run only for a commit whose value passes, or fails, the field's rules.                                        |

```ts title="forms/save-action.ts"
import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import { createFormEngine, type BuilderActionBaseContext, type FormActionTrigger } from '@schema-engine/forms';
import { textRegistration } from './engine';

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

interface SaveConfig extends ActionConfigBase<'save'> {
	endpoint: string;
}

export const saveAction = defineFormAction<SaveConfig>({
	$type: 'save',
	schema: z.object({ endpoint: z.string() }),
	metadata: { name: 'Save', defaultTriggers: [{ trigger: 'form_change', debounce: 800 }] },
	execute: async ({ config, trigger, field, changed, invalid, formData, fetch, signal }) => {
		const body = field ? { [field.path]: field.value } : { formData, changed, invalid };
		const response = await fetch(config.endpoint, {
			method: 'POST',
			body: JSON.stringify({ trigger, ...body }),
			signal,
		});
		return response.ok ? { success: true } : { success: false, error: `Save failed with ${response.status}` };
	},
});

export const saveEngine = createFormEngine({ elements: [textRegistration], actions: [saveAction] });

export const profileForm = saveEngine.defineForm({
	id: 'profile',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'text', name: 'name' },
				{ $type: 'text', name: 'email', rules: [{ $type: 'required' }, { $type: 'email' }] },
			],
		},
	],
	actions: [
		{
			$type: 'save',
			id: 'save-email',
			endpoint: '/api/profile',
			triggers: [{ trigger: 'field_commit', fields: ['email'], validity: 'valid', debounce: 300 }],
		},
		{
			$type: 'save',
			id: 'save-draft',
			endpoint: '/api/draft',
			triggers: [{ trigger: 'form_change', fields: ['name'], debounce: { wait: 1000, maxWait: 5000 } }],
		},
		{
			$type: 'save',
			id: 'audit',
			endpoint: '/api/audit',
			triggers: ['form_mount', 'form_unmount', 'form_reset', 'form_submit_invalid'],
		},
	],
});
```

`save-email` posts the email once the user leaves it with a new value that passes its rules, 300 ms after the last such commit; `save-draft` posts the form 1 s after `name` stops changing, and at least every 5 s while it keeps changing; `audit` answers lifecycle triggers by name. An entry without `triggers` runs on the registration's `defaultTriggers`, here a debounced `form_change`.

`fields` is applied before any timer, so an edit outside `fields` never resets a debounce. A newer commit of a field ends the entry's armed debounce before `validity` is judged, so an invalid commit never leaves the earlier value to be saved. A debounced run waits in the entry's lane, not in the sequence: the runtime starts it early before `step_leave`, before `form_submit_start` and on unmount, without waiting for it; a reset drops it; its result reaches `onActionResults` under the trigger that armed it; and a debounced item cannot be in a group. The runs of one entry in one lane never overlap, so a slower earlier save cannot land after a newer one; `AutoSaveStorage.save` receives `{ signal }`.

## The context

The context carries the values (`formData`), the step (`stepId`, `currentStep`, `totalSteps`), `isValid`, `errors` by dotted path and `dirty` (always set by the runtime, absent only in a hand-built context; both maps are plain records, so read a path by its own key, `Object.hasOwn(context.errors, path)` and `context.dirty?.[path] === true`, as a field named `toString` would otherwise find the method of `Object.prototype`; `true` at each dotted path whose value differs from the defaults, whoever wrote it, an action's `setValue` included; a value put back to its default or a reset clears it; one trigger shares one map across its actions, so a write shows from the next trigger on, and `form_submit` sees the writes of `form_submit_start`; on the submit triggers `formData` holds the submitted values while `dirty` is the live state), `fetch` (the engine's, with the CSRF policy applied), an abort `signal` (observe it in a long handler, as `actions.md` explains) and `form`: `reset()`, `setValue(name, value)`, `getValue(name)`, `validate()` (resolving `{ outcome }`, as the container's does) and `checkValidity()` (a boolean). Use `context.fetch` for every request an action makes.
