---
'@schema-engine/forms': patch
---

Export `optionValue` and `optionList` from `@schema-engine/forms/default-elements`. They are the value declarations of the choice elements: the value of one option that is not `disabled`, as the option declares it, and a list of them in which no option repeats. A custom choice element reuses them for its value instead of writing its own; a control whose keys are text maps a key back to its option first, since the value is the option's own `value` and a number stays a number.
