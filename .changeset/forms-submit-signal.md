---
'@schema-engine/forms': minor
---

`runtime.submit({ signal })` gives up the command that call started when the signal aborts, and ends `cancelled` at once; a submission whose actions started runs to its end.
