---
'@schema-engine/forms': patch
---

The docs and the skill now say what the JSON Schema of a form's submitted values guarantees (keys, types, value declarations, always-required keys) and what it leaves out (field rules and constraint-dependent required keys), with an example that validates on a server with `validateFormValues`. No behaviour changes.
