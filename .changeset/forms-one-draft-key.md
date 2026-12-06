---
'@schema-engine/forms': minor
---

The `auto_save` entry no longer takes `storageKey`, and a `reset` removes the draft at the key that `auto_save` writes.

A form has one draft: at `autosave_<formId>`, or at the key of `getStorageKey(formId)`. The per-entry `storageKey` wrote a draft that the `reset` never removed, so the next visit restored values the user had already submitted. The option is gone from the config schema and the JSON Schema export, and a leftover `storageKey` on an entry is ignored when the entry is parsed: later saves go to the form's key, which the `reset` clears. Only future writes change key: a draft already stored under a former per-entry `storageKey` stays there until the app removes or migrates it, for example once with `storage.remove('contact-draft')`.

`getStorageKey` now takes the form id, not the action context, and `formResetPlugin` takes it too: its default `clearDraft` removes the draft at that key, in the same per-key order as a save: a save still writing, or still waiting for `shouldSave`, finishes first, and one the reset aborted before it wrote writes nothing, so a storage that ignores the `AbortSignal` of its `save` cannot write the draft back either. `createBrowserActionRegistrations({ getStorageKey })` passes one function to both plugins, so they cannot disagree. `clearDraft` still replaces the removal as a whole. `getAutoSaveDraftStorageKey(formId)` is exported, so code that reads the draft itself, such as a restore on `form_mount`, uses the default key without spelling it.

Breaking: drop `storageKey` from `auto_save` entries, and give both plugins a `getStorageKey` that takes the form id.

Before:

```ts
// { "$type": "auto_save", "storageKey": "contact-draft" } wrote contact-draft, and a reset left it in storage
autoSavePlugin({ storage, getStorageKey: (context) => `form:${context.formId}` });
formResetPlugin({ storage });
```

After:

```ts
// { "$type": "auto_save" } writes the form's draft; a reset removes it
const getStorageKey = (formId: string) => `form:${formId}`;
autoSavePlugin({ storage, getStorageKey });
formResetPlugin({ storage, getStorageKey });
// or createBrowserActionRegistrations({ getStorageKey }) for both
```
