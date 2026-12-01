---
'@schema-engine/registry': patch
---

`ExportSchemaContext`, the second argument of the `resolve` option of `exportTreeSchema`, carries the `$type` of the registration whose schema is being written, so a custom `resolve` can name it in the error it throws, as the default does. The field is additive: a `resolve` that destructures only `io` and `target` is unchanged.
