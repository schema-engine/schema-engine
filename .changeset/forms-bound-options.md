---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The `options` of `select`, `radio`, `checkbox-group` and `combobox` are now optional (default `[]`) and may be bound to a derivation. A choice the new list lacks is kept and refused as `valueMismatch` until the user chooses again; the submission schema, `FormData` decoding and agent tool check a bound choice by type only. In the type of a normalized form config, `options` may therefore be absent or `{ $from }`: replace `element.options.map(...)` with a check such as `Array.isArray(element.options)` first.
