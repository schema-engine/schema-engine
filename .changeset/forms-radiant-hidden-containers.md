---
'@schema-engine/forms-radiant': patch
---

Fix a fieldset or other container hidden at first render never showing its fields, and a form with an array throwing when moved in the document (a moved array keeps its rows). Also fix server-rendered array rows, which printed fields their container hides and stopped following constraints after hydration.
