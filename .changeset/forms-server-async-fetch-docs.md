---
'@schema-engine/forms': patch
---

Document how a server keeps the `async` rule from requesting the URL a form author wrote: pass `createFormEngine({ fetch })` a function that allowlists hosts or refuses every request, or register an `async` rule of your own in `validations`, which replaces the built-in one. A refused request means the rule could not run, so the submission does not pass: `container.submit()` rejects with a `FormValidationFailure` (`reason: 'unavailable'`) and on the last step the runtime's `submit()` returns `'failed'` with a `validationFailed` failure. No code change.
