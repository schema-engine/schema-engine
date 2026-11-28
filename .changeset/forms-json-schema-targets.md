---
'@schema-engine/forms': minor
---

**JSON Schema targets use the Standard JSON Schema names, and an unsupported target throws.** Write `'draft-07'` and `'draft-04'` instead of `'draft-7'` and `'draft-4'` in `generateFormConfigSchema`, `generateJSONSchemaCollection` and `generateActionConfigSchema`. Their `target` is now `JSONSchemaTarget` from `@schema-engine/registry`: `'draft-2020-12'` (the default), `'draft-07'`, `'draft-04'` or `'openapi-3.0'`. Any other target, a misspelling included, throws before a schema is converted. The Standard converters of `getFormConfigStandardSchema()` and `getActionConfigStandardSchema()` throw the same way, where they used to hand the string to Zod. `submissionSchema` writes `'draft-2020-12'`, `'draft-07'` and `'openapi-3.0'` only and now checks the target before any field: a `'draft-04'` submission export throws, where 0.5 passed it to a non-Zod field's own converter.

```ts
// before
engine.generateFormConfigSchema({ target: 'draft-7' });
engine.generateJSONSchemaCollection({ target: 'draft-4' });
// after
engine.generateFormConfigSchema({ target: 'draft-07' });
engine.generateJSONSchemaCollection({ target: 'draft-04' });
```

A `'draft-04'` export addresses its collection entries and its form config document by `id`, the identifier a draft-04 validator reads, where it wrote `$id`.

**The export types the children of every container.** The `elements` of every container are typed by what the container accepts, whichever library wrote its schema. In 0.5 only a Zod schema whose `elements` was a plain array, a pipe or a prefault was typed, so a Valibot or hand-written container, a Standard JSON Schema one, and a Zod container whose `elements` was `optional`, `default`, `nullable` or `readonly` listed children that accepted any object, and `accepts` was not in the export.

- Each child is `{ anyOf: [{ $ref }, ...] }` over the `accepts` of the container's `childPaths` (every element of the engine without `accepts`), in `generateFormConfigSchema()`, `generateJSONSchemaCollection()` and the Standard JSON Schema getters. The items of the list change, and its `required`, `minItems` and `maxItems` stay.
- Each child refers to the definition of an element (`#/$defs/element:tab`, or its URI in a collection), not to the shared `__schema0` definition that held the element union in 0.5.
- An element, an action or a recipe whose schema the export cannot read (a Valibot schema, a hand-written one) is a definition of the form config and an entry of `generateJSONSchemaCollection()`, as one that exports itself is. A container of that kind is an object that holds its `$type`, its appearance axes and an optional `elements` list, typed the same way. `generateActionConfigSchema(type)` and `getActionConfigStandardSchema(type)` answer for such an action with an object that holds its `$type` and the `id`, `enabled` and `triggers` every action carries, where they returned `undefined`.
- Two mistakes throw a `RegistryError` when you export, not when the engine is built: `'unknown-accepted-type'` when `accepts` names a `$type` that no element registers, and `'unreachable-child-path'` when the container's `elements` is nullable or behind `allOf`, a union or a reference, or when the container's Standard JSON Schema is a resource of its own: a non-fragment `$id` (`id` for draft-04). Remove that identifier; a fragment such as `$id: '#panel'` is fine.
- An open slot is a list: a container written as a Standard JSON Schema with an open `elements` (`{}`) exports `{ type: 'array', items: ... }`, since forms reads `elements` only as a list (a container declares `list: true`).
