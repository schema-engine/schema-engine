---
'@schema-engine/forms-radiant': patch
---

An input OTP no longer carries `aria-required` or `aria-invalid` on its fieldset, whose `group` role takes neither: each slot of a required code carries `aria-required`, and each slot is invalid and shows the error border while the field has an error.
