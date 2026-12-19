---
'@schema-engine/forms-radiant': minor
---

The number input renders inside its own `se-number` host, which is now the control of its field. Its `rui-number-field` sits one level deeper, and `input` and `change` reach the field and its ancestors from `se-number`, whose `value` is a number, so update selectors and listeners that expect `rui-number-field` or its input there.
The lazy registrations now load the number input with the other widgets, on first use.
