---
'@schema-engine/forms-react': minor
---

`useFormField(config, { controlled: true, onChange })` returns one `onChange` that writes the value and then calls yours, and it now does neither while the field is `disabled` as well as `readOnly`; yours is not called for a list the field already holds. The registry's controlled fields use it, so re-adding one needs this release of the packages. `combineHandlers` is deprecated for forwarding a field's `onChange`, and stays exported. While a bound list is not ready, a registry multiple choice keeps a disabled choice it holds, as Forms Radiant does; re-add the combobox element items together with their primitives, which disable that choice's chip button.
