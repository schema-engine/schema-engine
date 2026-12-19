---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Forms can compute content from their fields: `defineDerivation` registers a function of named inputs with `createFormEngine({ derivations })`, a form lists entries in `derivations`, and `runtime.getDerived(id)` (`context.form.getDerived` in an action) reads each result. A derivation declared `async: true` may answer with a promise and be debounced, and its `fetch` reaches only the page's origin and the engine's `derivationOrigins`; `validateForm` checks references, `runDerivation` in `@schema-engine/forms/testing` runs one as the engine does, and both debuggers show each status (`showDerived`).
