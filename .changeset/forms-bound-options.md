---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

A document may now leave out the `options` of `select`, `radio`, `checkbox-group` and `combobox` (default `[]`) or bind them to a derivation: a choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again, and the submission schema, `FormData` decoding and agent tool check a bound choice by type only. `render` of these elements now takes `derived`, so pass `derived: {}` where you call it yourself, and put an `InputRegistration<'select', S>` annotation on the `defineInput` call itself, as a registration built without one no longer fits that type.
