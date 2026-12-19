---
'@schema-engine/forms': minor
---

The state container has `write(entries)`, which writes several paths as one change; it is optional on `FormStateContainer`, `runtime.container` always has it (so a hand-built or mocked `FormRuntime` has to supply it), and the conformance suite checks it where present. The agent tool now fills the form as one change, and a call cancelled while the form is checked stops the submission it started and takes back what nobody has changed since.
