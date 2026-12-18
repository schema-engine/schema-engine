---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The `options` of `select`, `radio`, `checkbox-group` and `combobox` now default to an empty list and may be bound to a derivation, so a choice can offer only what another value allows or what a server lists. A choice the new list does not hold is kept and refused as a `valueMismatch`; a server's submission schema and a `FormData` post check only its type. The state container takes a new optional `bound` option, which `createFormRuntime` passes, and a native `select` in Forms React follows its options when they change.
