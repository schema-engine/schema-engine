---
'@schema-engine/forms-react': patch
---

A native `select`, radio or checkbox bound with `useFormField` now writes the value its option declares, so a number stays a number. A single `select` also follows options that change, and shows nothing chosen, instead of its first option, for a value no option has.
