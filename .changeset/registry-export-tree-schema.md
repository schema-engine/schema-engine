---
'@schema-engine/registry': minor
---

New: the JSON Schema of a whole tree of registrations, and the helpers a domain package uses to write JSON Schema itself.

`exportTreeSchema(lookup, options)` composes the document at the JSON Schema level, so it does not depend on the validator. `lookup` is a registry or a list of registries.

```ts
import { exportTreeSchema } from '@schema-engine/registry';

const schema = exportTreeSchema(nodes, { accepts: ['page'] });
// { $schema, $defs: { page, section, ... }, anyOf: [{ $ref: '#/$defs/page' }] }
```

- One definition per `$type` under `$defs`. Each child path replaces only its slot, by the union of its `accepts` (every `$type` of the lookup without one): an array slot gets `items`, an object slot becomes the union, and an open slot becomes `{ anyOf: [child, array of children] }`, or an array of children for a `list` path. `required`, `minItems`, `maxItems` and the sibling keys stay.
- Each schema is read by `options.resolve`, by default its `~standard.jsonSchema`; a schema it cannot read is listed by an open object that holds its `$type` and child paths. Options: `accepts` (the root), `io` (`'input'` by default), `target` and `resolve`.
- A slot the export cannot reach (behind `allOf`, a `$ref` or a union, nullable, or inside a schema with an `$id` of its own), a `$type` a child path accepts that the lookup lacks, and a definition a schema brings along that takes the name of a `$type` throw a `RegistryError` with the codes `'unreachable-child-path'`, `'unknown-accepted-type'` and `'definition-name-clash'`.
- A schema written as a document of its own is moved into the document, and its `$defs` and anchors are renamed per owner, so two owners never write the same name. A lifted definition is `<owner>.<name>`, with each `.` and `_` of the owner escaped as `_2e_` and `_5f_`. An anchor is `o<owner>.<name>`, with every character of the owner outside `[A-Za-z0-9-]` escaped the same way (`ui/button` becomes `oui_2f_button`). A name that is still taken throws `'definition-name-clash'` and nothing is overwritten.

`JSONSchemaTarget` is exported: `'draft-2020-12' | 'draft-07' | 'draft-04' | 'openapi-3.0'`, the Standard JSON Schema names, as a closed set. Each API throws for a target it does not write before it converts a schema: `exportTreeSchema` writes `'draft-2020-12'` (the default) and `'draft-07'`, and any other value, a misspelling or `'openapi-3.0'` included, throws an `Error` instead of writing a document without `$schema`.

The new subpath `@schema-engine/registry/json-schema` exports:

- `assertJSONSchemaTarget(target)`: throws unless a string is a `JSONSchemaTarget`, and narrows it to one. Use it for the `target` of a Standard JSON Schema converter's options, which the Standard type leaves open.
- `replaceChildSlot(definition, { $type, keys, list? }, union, { target })`: replaces the slot a child path names in a registration's JSON Schema, and only the slot, as `exportTreeSchema` does. An unreachable slot throws `RegistryError` `'unreachable-child-path'`, and a path without keys throws `'invalid-child-paths'`.
- `createJSONSchemaEmbedder(target, placement)`, with `embed`, `embedDefinition(own, name)` and `finish(written)`: moves schemas written as documents of their own into one document or collection. It throws for a target that is not a `JSONSchemaTarget`.
- `definitionRef(target, name)` and `definitionsKeyword(target)`: the `$ref` to the definition of a name (`#/$defs/<name>` for `'draft-2020-12'`, `#/definitions/<name>` for any other target) and the keyword it sits under. A name such as `element:tab` or `user@host` stays as written in the reference.
- `idKeyword(target)` (`'id'` for `'draft-04'`, `'$id'` otherwise) and `startsResource(schema, target)`: whether a schema sets its identifier to something other than a fragment, which makes it a resource of its own.
- `readStandardJSONSchema(schema)`: the Standard JSON Schema converter of a schema, for a `resolve` that falls back to it.

```ts
import { assertJSONSchemaTarget, definitionRef, replaceChildSlot } from '@schema-engine/registry/json-schema';

assertJSONSchemaTarget(options.target); // throws for 'draft-7'; narrows to JSONSchemaTarget
replaceChildSlot(
	definition,
	{ $type: 'group', keys: ['elements'], list: true },
	{ anyOf: [{ $ref: definitionRef('draft-2020-12', 'input') }] },
	{ target: 'draft-2020-12' },
);
```
