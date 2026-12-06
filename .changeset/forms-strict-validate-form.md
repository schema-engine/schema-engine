---
'@schema-engine/forms': minor
---

Add a strict form validation for a server that publishes authored forms. `engine.validateForm(json, { strict: true })` and `engine.safeValidateForm(json, { strict: true })` refuse a constraint whose `field` resolves to no field the form declares, as an issue at the constraint's `field`, instead of the console warning a plain validation logs once per form. A form the engine already normalized is checked too, with its sources resolved as in its JSON. The option types are exported as `ValidateFormStrictOption` and `ValidateFormValuesOption`. Without `strict` nothing changes: a host may still render that field itself (React's `useFormField`).

```ts
const result = engine.safeValidateForm(json, { strict: true });
// { success: false, issues: [{ path: ['steps', 0, 'elements', 1, 'constraints', 0, 'field'], message: "Constraint 'equals' reads 'plans', ..." }] }
```
