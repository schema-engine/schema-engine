---
'@schema-engine/forms': patch
---

Fix the values type of a one-child list whose child has a list default, such as a checkbox group with `defaultValue: ['a']`: it typed the rows as objects, while the form submits the child's values. The type now matches the submission, as for any other one-child list.
