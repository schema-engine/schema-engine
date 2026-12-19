---
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

Fix nested arrays: the add button of an array whose only child is an array did nothing, a custom render that copies an array's children broke it, and Forms Radiant took the wrong row shape after hydration and rendered an array inside a row with no rows on the server.
