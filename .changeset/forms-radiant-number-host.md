---
'@schema-engine/forms-radiant': minor
---

Breaking: the number input now renders inside an `se-number` host, which is the control of its field: `rui-number-field` sits one level deeper, and `input` and `change` reach the field from `se-number`, whose `value` is a number. Update selectors and listeners that expect `rui-number-field` or its input there. Check: search your styles, tests and scripts for `rui-number-field` and move each selector or listener that targets the number input to `se-number`.
