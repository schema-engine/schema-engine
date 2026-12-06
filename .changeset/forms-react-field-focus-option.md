---
'@schema-engine/forms-react': minor
---

`useFormField(config, { focus })` moves focus into a field whose root takes none, such as a date picker of segments or a slider whose thumb is the focusable part. `setFocus`, a failed submit and a new row call `focus(element)` with the element `fieldProps.ref` is on instead of focusing it, and that element then only places the field in document order and needs no focusable wrapper. A focus that `focus` moves before it returns is reported as the program's.
