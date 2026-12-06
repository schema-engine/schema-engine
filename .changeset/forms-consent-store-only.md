---
'@schema-engine/forms': minor
---

Breaking: `GDPRConsent` stores consent only: `saveDraft`, `loadDraft` and `clearDraft` are removed, and revoking consent no longer lets a save already past its consent check leave a draft behind.

The consent tool's draft calls read and wrote at once, outside the order `auto_save` and `reset` keep, and at `autosave_<formId>` even when the registrations used a custom `getStorageKey`, so a draft read on mount could miss a save still writing, and a draft written or cleared through the tool could be overwritten or left behind. Drafts now have one API: `auto_save` writes them, `reset` removes them, and `loadDraft(storage, key)` from `@schema-engine/forms` reads them in order.

`revokeConsent()` removed the tracked drafts at once, but a save whose consent check had already passed could still write afterwards. Now an `auto_save` whose `shouldSave` answers with a boolean writes in the same step as the check, and revoking consent also removes each draft key with a save still pending in the order of a `localStorage` adapter over that storage once that save finishes, including a key it writes for the first time. Pass one adapter per Web Storage to the actions and `loadDraft`, as `createBrowserActionRegistrations` does with `localStorageAutoSaveStorage`.

Before:

```tsx
const [draft] = useState(() => GDPRConsent.loadDraft('contact'));
```

After, as an action on `form_mount`:

```ts
import { getAutoSaveDraftStorageKey, loadDraft } from '@schema-engine/forms';
import { localStorageAutoSaveStorage } from '@schema-engine/forms/browser';

const draft = await loadDraft(localStorageAutoSaveStorage, getAutoSaveDraftStorageKey(context.formId));
```

`loadDraft` does not ask for consent, as `GDPRConsent.loadDraft` did; without consent there is no draft to read, since `auto_save` writes none and revoking removes them. A `GDPRConsent.saveDraft` or `clearDraft` call becomes an `auto_save` or `reset` action.
