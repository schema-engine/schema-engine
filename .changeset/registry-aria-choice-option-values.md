---
'@schema-engine/forms-react': patch
---

The shadcn registry's React Aria `radio`, `select` and `combobox` write the value the chosen option declares, so an option with a number value submits a number. Before, they wrote the text React Aria holds the option as (`"1"` for `1`), which the element's value declaration refused at submit. The React Aria `combobox` with `multiple` now keeps every chosen option; before, it kept none. Re-run `shadcn add` to update the copied widgets.
