---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The `options` of `select`, `radio`, `checkbox-group` and `combobox` default to an empty list and may be bound to a derivation; a server's submission schema and a `FormData` post check only the type of such a choice, and the state container takes an optional `bound` option (`now` and `settled` value schemas), which `createFormRuntime` passes. A choice a new list does not hold is kept, shown as chosen by nothing and refused as a `valueMismatch` until the visitor chooses again; a pick among several choices of a list that is ready leaves out the values it lacks or disables and writes the others as their options declare them, and a native choice control of Forms React follows its options and writes the value the picked option declares.
