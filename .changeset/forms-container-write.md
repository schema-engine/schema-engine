---
'@schema-engine/forms': minor
---

The state container has `write(entries)`, which writes several paths as one change. It is optional on `FormStateContainer`, but `runtime.container` always has it, so a hand-built or mocked `FormRuntime` must now add it to its `container`.
