---
'@schema-engine/registry': minor
---

`exportTreeSchema` throws for a schema its default `resolve` cannot write, instead of listing it as an open node. A schema with no `~standard.jsonSchema`, such as any `zod/mini` schema, used to be exported as `{ type: 'object', properties: { $type: { const } } }`, so the document accepted anything under that `$type` and nothing said so. The default now throws a `RegistryError` with the new code `'schema-without-json-schema'`, which names the `$type`.

```ts
import { exportTreeSchema } from '@schema-engine/registry';

// Before: a zod/mini registration was listed as an open node, silently.
exportTreeSchema(registry);

// After: that call throws RegistryError 'schema-without-json-schema' for the first such $type.
// Convert the schemas yourself (Zod's own converter reads classic and mini schemas):
exportTreeSchema(registry, {
	resolve: (schema, { io, target }) =>
		schema instanceof z.core.$ZodType ? z.toJSONSchema(schema, { io, target }) : undefined,
});

// Or keep the open nodes, now on purpose:
exportTreeSchema(registry, { resolve: () => undefined });
```

A `resolve` of your own that returns `undefined` still lists the schema as an open node. Only the default changed.
