---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

A key at the root of a form or in a step that the form does not declare is now the issue `forms/unknown-root-key` or `forms/unknown-step-key` instead of being dropped, and the JSON Schema export closes both with `additionalProperties: false`: move what you keep in a form beside it. `getDerived` is now required on `FormRuntime` and on the `form` of an action context, so a runtime or a test context written by hand supplies it (`() => undefined` when nothing reads a derivation).
