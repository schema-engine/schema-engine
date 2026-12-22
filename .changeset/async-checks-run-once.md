---
'@schema-engine/forms': patch
'@schema-engine/registry': patch
---

An async rule in the `string`, `date` or `number` category is now asked once per validation and keeps the `params` of its answer (#765). A Zod schema with an asynchronous check no longer starts it twice each time it is validated, which left an unhandled rejection that could end a Node server.
