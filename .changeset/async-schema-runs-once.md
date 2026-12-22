---
'@schema-engine/forms': patch
---

An asynchronous check in a Zod value schema or in the application's submission schema now runs once instead of twice, and a schema that must answer at once no longer leaves its rejection unhandled.
