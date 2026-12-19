---
'@schema-engine/forms-radiant': patch
---

Fix a fieldset or other container that is hidden at first render never showing its fields. Also fix server-rendered array rows, which printed fields their container hides and stopped following constraints after hydration, and forms with an array that threw when moved in the document. A moved array keeps its rows.
