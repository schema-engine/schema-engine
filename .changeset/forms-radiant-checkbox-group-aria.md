---
'@schema-engine/forms-radiant': patch
---

A checkbox group and an input OTP no longer carry `aria-required` or `aria-invalid` on their `group`, which takes neither. Each checkbox or slot is invalid while the field has an error, each slot of a required code is `aria-required`, and a required checkbox group is described as "Required".
