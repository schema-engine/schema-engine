---
'@schema-engine/forms': minor
---

`choiceOptions(optionSchema)`, exported from `@schema-engine/forms/default-elements`, builds the `options` list of a choice element from an option schema of your own, with the duplicate-value check of `ChoiceOptionsSchema` (`forms/duplicate-option-value`, values compared as text). A custom choice element whose options take another key passes `z.extend(ChoiceOptionSchema, { image: z.string() })`, which stays strict and keeps the `forms/empty-option-value` check. `ChoiceOptionsSchema` is now `choiceOptions(ChoiceOptionSchema)` and is unchanged.
