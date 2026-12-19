---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The `options` of `select`, `radio`, `checkbox-group` and `combobox` are now optional (default `[]`) and may be bound to a derivation: a choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again, and the submission schema, `FormData` decoding and agent tool check a bound choice by type only. `options` may be `{ $from }` in types only on an engine with `derivations`, for a form that writes one or that `validateForm` read, and `render` of these elements now takes `derived`, so pass `derived: {}` where you call it yourself.
