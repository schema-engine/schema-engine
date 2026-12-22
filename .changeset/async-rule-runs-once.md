---
'@schema-engine/forms': patch
---

An async rule in the `string`, `date` or `number` category now runs once per validation, keeps the `params` of its answer and no longer leaves an unhandled rejection, which could end a Node server (#765).
