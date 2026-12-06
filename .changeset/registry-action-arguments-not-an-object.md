---
'@schema-engine/registry': minor
---

New `RegistryErrorCode` `'action-arguments-not-an-object'`: a domain package (forms) refused to write the JSON Schema of an action (`$type`) whose arguments schema does not export as a plain object schema at its root. `registry` itself never throws it, like `'invalid-declaration'`. A `switch` over `RegistryErrorCode` that checks it covers every code needs a case for it.
