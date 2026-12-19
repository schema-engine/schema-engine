---
'@schema-engine/forms-radiant': minor
---

The number input now renders inside an `se-number` host, which is the control of its field: `rui-number-field` sits one level deeper, and `input` and `change` reach the field from `se-number`, whose `value` is a number. Update selectors and listeners that expect `rui-number-field` or its input there.
