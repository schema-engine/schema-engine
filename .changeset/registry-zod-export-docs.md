---
'@schema-engine/registry': patch
'@schema-engine/layout': patch
---

Document how Zod schemas export through `exportTreeSchema`. Classic `zod` carries `~standard.jsonSchema`, `zod/mini` does not, and a classic schema that embeds a mini one (every schema of `@schema-engine/layout` is one) throws in that converter, which Zod keeps partial so an app bundles only the flavour it uses. `z.toJSONSchema` is Zod's complete converter, so the way to export Zod schemas is `resolve: (schema, { io, target }) => (schema instanceof z.core.$ZodType ? z.toJSONSchema(schema, { io, target }) : undefined)`. Zod writes a union of primitives as a `type` list, which strict Ajv refuses unless it is created with `allowUnionTypes: true`. The `hint` of a registry reaches only an unregistered `$type` in a slot without `accepts`, or an accepted `$type` nobody registered.
