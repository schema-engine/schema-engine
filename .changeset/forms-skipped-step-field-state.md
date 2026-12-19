---
'@schema-engine/forms': patch
---

Fix a field or array in a step hidden at first render staying disabled once the step shows. The state of a skipped step's fields now says whether their constraints disable and require them.
