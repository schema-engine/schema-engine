---
'@schema-engine/forms': minor
---

A field's value declaration (the `value` of its registration, with its refinements) now runs with the field's rules, on the same triggers, instead of only when the whole form is parsed after a submit. What it refuses is the field's error `{ type: 'valueMismatch', source: 'validation', message, params? }`, with the contract's own text and a refinement's `params`, so a contract refine shows under the field with `aria-invalid` and is focused on an invalid submit, in every renderer. It runs once no rule reports an error, so a value a rule refuses is reported once, and an optional field left empty skips it. `validateFormValues` runs it too. A value schema that throws fails the submit with `validationFailed`. The form-level `valueMismatch` submission failure remains for what no field holds: a list or group of the wrong shape, an asynchronous value schema and the application's bound schema.

Breaking: a value a field's declaration refuses no longer fails the submission as a form-level `valueMismatch` with that path; read it from the field's error, and from `context.invalid` of `form_submit_invalid`.
