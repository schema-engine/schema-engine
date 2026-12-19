---
'@schema-engine/forms-radiant': minor
---

`FormRenderer` and `se-form-renderer` take an optional `messages` setting that translates the text no config holds, such as the clear button of a select, the number input's steppers and the drop zone's prompts, accepted types and file sizes. A `requiredText` passed to `FormField` wins over it.
