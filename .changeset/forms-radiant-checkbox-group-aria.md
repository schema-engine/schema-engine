---
'@schema-engine/forms-radiant': patch
---

A checkbox group no longer carries `aria-required` or `aria-invalid` on its `group` role, which takes neither: each checkbox is invalid while the group has an error, and the marker in its label says it is required.
