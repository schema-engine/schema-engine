---
'@schema-engine/forms': minor
---

The state container has `write(entries)`, which writes several paths as one change and returns an undo; it is optional on `FormStateContainer`, `runtime.container` always has it, and the conformance suite checks it where present. The agent tool now fills the form as one change, and a call cancelled while the form is checked stops the submission it started and takes that change back.
