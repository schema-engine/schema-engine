---
'@schema-engine/forms': minor
---

The runtime fires `form_submit_invalid` and `step_invalid` when validation refuses a submit or a move forward, with the failing paths in `context.invalid`. Before, a refused submit or Next ran no action at all (`form_submit_start` comes only after validation passed), and Radiant alone derived a DOM event, `se-action-submit-invalid`, that React did not have.

`form_submit_invalid` fires once per submit that ends before `form_submit_start`: validation found errors (`invalid` lists their paths), validation could not run (`invalid` is empty), or the values do not match what the form declares (`invalid` lists the mismatching paths). `step_invalid` fires for a Next, a jump or a submit on an earlier step that validation refused, with the failing paths of the step (empty when validation could not run). Neither is awaited, so a slow action does not hold the form's lock, and neither fires for a check an edit outran. Radiant's `se-action-submit-invalid` is kept and fires on exactly the outcomes that fire `form_submit_invalid`.

Before:

```ts
// no action ran when a submit or Next was refused; React had no signal
```

After:

```ts
{ id: 'track', $type: 'gtm_event', eventName: 'form_invalid', triggers: ['form_submit_invalid', 'step_invalid'] }
// the action reads context.invalid, such as ['email']
```
