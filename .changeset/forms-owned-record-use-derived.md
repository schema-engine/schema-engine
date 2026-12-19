---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
---

A stored record loads with the bound defaults its user wrote by hand still theirs: `createFormRuntime` takes `owned` and `reset(values, { owned })` (also through `useFormContext().reset`) takes the same list, as the `owned` of a snapshot gives it. `@schema-engine/forms-react` adds `useDerived(id)`, a hook for the result of a derivation outside a bound prop, which the form debugger now uses.
