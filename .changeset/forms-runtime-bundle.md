---
'@schema-engine/forms': patch
---

`createFormRuntime` and `@schema-engine/forms/state-container` no longer bundle the schemas that describe an authored form: the runtime is about 29 KiB smaller minified (123.7 to 94.4 KiB) and the state container about 29 KiB (89.2 to 60.0 KiB).
