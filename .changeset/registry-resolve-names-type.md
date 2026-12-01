---
'@schema-engine/registry': minor
---

`ExportSchemaContext`, the second argument of the `resolve` option of `exportTreeSchema`, carries the `$type` of the registration whose schema is being written, so a custom `resolve` can name it in the error it throws, as the default does. A `resolve` that destructures only `io` and `target` is unchanged.

`$type` is required, so code that builds an `ExportSchemaContext` itself, such as a test that calls a `resolve` directly, passes it:

```ts
// before
myResolve(schema, { io: 'input', target: 'draft-2020-12' });
// after
myResolve(schema, { io: 'input', target: 'draft-2020-12', $type: 'card' });
```
