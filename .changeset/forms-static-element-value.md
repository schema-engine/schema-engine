---
'@schema-engine/forms': patch
---

`submissionSchema` leaves out a named element whose registration declares no `value`, such as a submit button made with `defineStatic`: `onSubmit` no longer receives a value posted at that name, which is dropped like any key no field declares. The JSON Schema, and so the agent tool's input schema, has no property for it. This matches `ValuesOf`, which already left such an element out.
