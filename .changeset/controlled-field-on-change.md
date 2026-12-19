---
'@schema-engine/forms-react': minor
---

`useFormField(config, { controlled: true })` now ignores its `onChange` while the field is `disabled`, as while `readOnly` (write such a field from code with `setValue`), and takes an `onChange` option that it calls after writing. Replace the now deprecated `combineHandlers(onChange, yours)` with `{ controlled: true, onChange: yours }`, and upgrade the packages before re-adding a controlled field from the registry.
