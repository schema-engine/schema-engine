---
'@schema-engine/forms': patch
---

Export `optionValue` and `optionList` from `@schema-engine/forms/default-elements`. They are the value declarations of the choice elements: the value of one option that is not `disabled`, as the option declares it, and a list of them in which no option repeats. A custom choice element, or a host that maps text keys (React Aria's) back to options, reuses them instead of writing its own.
