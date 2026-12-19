---
'@schema-engine/forms-react': minor
---

`useFormField(config, { controlled: true })` now ignores its `onChange` while the field is `disabled`, as it already did while `readOnly` (write such a field from code with `setValue`), and takes an `onChange` option that it calls after writing. `combineHandlers` is deprecated: replace `combineHandlers(onChange, yours)` with the option `{ controlled: true, onChange: yours }`. The registry's controlled fields use the option, so re-adding one needs this release of the packages.
