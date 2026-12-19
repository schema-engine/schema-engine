---
'@schema-engine/forms-react': minor
---

`useFormField(config, { controlled: true, onChange })` returns one `onChange` that writes the value and then calls yours, and it now does neither while the field is `disabled` as well as `readOnly`. The registry's controlled fields use it, so re-adding one needs this release of the packages.
