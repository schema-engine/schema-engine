---
'@schema-engine/forms-radiant': minor
---

`FormRenderer` and `se-form-renderer` take an optional `messages` setting that translates the text no config holds, such as the clear button of a select, the remove buttons of chips, the number input's steppers and the drop zone's prompts and accepted types. A drop zone now writes file sizes with `Intl.NumberFormat`, in the language of `messages.locale`, so `1.00KB` reads `1.00kB`. The hidden "Required" of a required checkbox group stays untranslated unless you pass `requiredText`.
