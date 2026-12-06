---
'@schema-engine/forms': patch
---

A validation registration written in place (in `createFormEngine({ validations })`, an element's `validations` or the registry factories) takes `metadata: { name, description }`, as a built-in rule declares it, so a host that re-declares a built-in such as `phone` can copy its `metadata`. Before, `description` failed to compile there.
