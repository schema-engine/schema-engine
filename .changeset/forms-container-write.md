---
'@schema-engine/forms': minor
---

Breaking: the state container has `write(entries)`, which writes several paths as one change. It is optional on `FormStateContainer`, but `runtime.container` always has it, so a hand-built or mocked `FormRuntime` must now add it to its `container`; the same hand-built runtime also needs `getDerived` (see the closed config keys change), and a hand-built action context `omitSensitive` (see the `auto_save` and `gtm_event` change). Check: search your code and tests for a hand-built or mocked `FormRuntime` and add `write` to its `container`.
