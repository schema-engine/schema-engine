---
'@schema-engine/registry': patch
'@schema-engine/layout': patch
---

Document how Zod schemas export through `exportTreeSchema`. Classic `zod` carries `~standard.jsonSchema`, `zod/mini` does not, and a classic schema that embeds a mini one (every schema of `@schema-engine/layout` is one) throws in Zod's converter, so for Zod pass `resolve: (schema, { io, target }) => z.toJSONSchema(schema as z.core.$ZodType, { io, target })`. The cast is temporary. Zod writes a union of primitives as a `type` list, which strict Ajv refuses unless it is created with `allowUnionTypes: true`. The `hint` of a registry reaches only an unregistered `$type` in a slot without `accepts`, or an accepted `$type` nobody registered.
