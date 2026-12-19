---
'@schema-engine/forms': minor
---

`createAsyncRuleHandler` checks can read other fields: the check's context has `dependsOn`, the current value of each reference the registration declares through `dependsOn`. The answer cache is keyed by those values too, so an answer for one country is never served for another; a dependency that is not plain JSON data makes the check always ask. A refusal can answer `{ valid: false, params }`, which reach the issue after the registration's own `params` so a formatter can localize a sub-case. `ValidationContext` has an optional `dependsOn`, set by the registry.
