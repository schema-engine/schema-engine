---
'@schema-engine/forms': minor
---

Actions read `dirty`, the dotted paths whose value differs from the defaults (an action's `setValue` counts; putting the value back or a reset clears it). `dirty` is now required on `FormActionContextFormState` and on a hand-built `BuilderActionBaseContext`.
