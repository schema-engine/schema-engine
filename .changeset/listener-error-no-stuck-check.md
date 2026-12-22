---
'@schema-engine/forms': patch
---

An error thrown by a listener of the runtime or the state container, or by `onChange`, is now logged instead of thrown, so it no longer keeps other listeners from hearing, leaves a validation waiting for a derived answer or surfaces as an unhandled rejection. `setValue`, `focus`, `blur` and the other commands no longer throw it. `formStateContainerConformance` now checks this, so a state container of your own has to do the same.
