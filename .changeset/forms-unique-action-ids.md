---
'@schema-engine/forms': minor
---

`validateForm` refuses an action `id` that repeats within the list a trigger dispatches, the form's `actions` plus one step's (every step's on a single-step recipe), as a `registry/duplicate-identity` issue at the later entry's `id` that names the first; the same `id` on two wizard steps stays allowed. Step ids are checked by the same helper and keep `forms/duplicate-step-id`, but the message now names the first step. Before, a form with `{ id: 'save' }` in its `actions` and in a step's `actions` validated and `onActionResults` reported two results with `actionId: 'save'`; now rename one, for example `{ id: 'save-draft' }`.
