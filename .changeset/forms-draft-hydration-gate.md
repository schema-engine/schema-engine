---
'@schema-engine/forms': minor
---

`form_change` actions wait until the `form_mount` actions have settled, and `loadDraft` reads a draft in order with its saves, so a draft restored on mount is no longer overwritten.

An action that restored the draft on `form_mount` raced `auto_save`: a visitor who typed while a slow draft was loading, then paused past the debounce, had the stored draft overwritten before the restore read it, and the earlier draft was lost. Now `form_change` waits for `form_mount`, as a store waits for its rehydration. A change made meanwhile is not lost: once `form_mount` settled, one `form_change` reports every path that changed since, with the values current then, and a debounced entry waits for quiet from there. A form whose actions, and those of the step it mounts on, include no `form_mount` does not wait. The change is reported to the `form_change` actions of the step current when the wait ends. Every `form_mount` action holds the wait, so keep them short and give a remote load a timeout: one that never settles stops `form_change` for the life of the form. A `form_mount` cut by an unmount (StrictMode, a DOM move of a Radiant form) keeps the wait until its retry on the next mount settled. A form removed for good before then reports nothing to `form_change`, so the draft it was restoring stays as it was.

`loadDraft(storage, key)` reads the draft once every save and removal of the key started earlier has settled, and a later save waits for the read. Give it the storage object `autoSavePlugin` was given (`localStorageAutoSaveStorage` from `@schema-engine/forms/browser` when `createBrowserActionRegistrations` got none) and its key, `getAutoSaveDraftStorageKey(formId)` or the result of your `getStorageKey`. A synchronous `load`, such as the browser storage's, still runs at once when nothing is pending; the result comes as a promise.

Before:

```ts
// restore on form_mount; auto_save could write over the draft before this read it
const draft = await storage.load(getAutoSaveDraftStorageKey(formId));
```

After:

```ts
// form_change waits for this action, and the read waits for a save of the key still writing
const draft = await loadDraft(storage, getAutoSaveDraftStorageKey(formId));
```
