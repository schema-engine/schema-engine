---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Breaking: the `options` of `select`, `radio`, `checkbox-group` and `combobox` may now be bound to a derivation (`{ $from }`, read as `[]` until it answers) instead of a list, and a document still writes one or the other: a choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again, and the submission schema, `FormData` decoding and agent tool check a bound choice by type only. `render` of these elements now takes `derived`, so pass `derived: {}` where you call it yourself. A `defineInput` result no longer fits `InputRegistration<'select', S>` when assigned later: annotate the variable that receives the call instead. Check: search your code for calls of `render` of a `select`, `radio`, `checkbox-group` or `combobox` registration and pass `derived: {}`, and for a `defineInput` result assigned to a variable typed `InputRegistration<'select', S>`.
