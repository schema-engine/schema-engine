---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Forms can compute content from their fields: `defineDerivation` registers a function of named inputs with `createFormEngine({ derivations })`, a form lists entries in `derivations`, `validateForm` checks their references, input names, kinds and cycles at the path of the key, and `runtime.getDerived(id)` or `context.form.getDerived` in an action reads each result. `runDerivation` in `@schema-engine/forms/testing` runs a registration as the engine does, and both debuggers list each derivation with its status, never its value.
