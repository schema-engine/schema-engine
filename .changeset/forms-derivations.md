---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Forms can compute content from their fields. `defineDerivation` registers a function of named inputs with `createFormEngine({ derivations })`, a form lists entries in `derivations`, and `validateForm` checks their references, input names, kinds and cycles at the path of the key. `runtime.getDerived(id)` and `context.form.getDerived(id)` in an action answer `idle`, `ready` or `error`, computed only when read, and `runDerivation` in `@schema-engine/forms/testing` runs a registration as the engine does. Both debuggers list each derivation with its status, never its value.
