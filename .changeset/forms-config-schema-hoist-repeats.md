---
'@schema-engine/forms': minor
---

Define every subschema the form config JSON Schema repeats once. `generateFormConfigSchema()` already wrote the grid, constraint and rule subschemas once; it still wrote every other repeat in full, such as each element's option list and label, text and boolean keys. Every subschema the document would write more than once is now a definition, referred to by `$ref` wherever it was written, when that makes the document shorter. All 18 default elements export as 47 KB instead of 70 KB (`draft-2020-12`, `io: 'input'`; 49 KB instead of 71 KB for `draft-07`), and a catalog of 30 elements that share option and locale shapes as 57 KB instead of 103 KB. The document accepts exactly what it did, for every target, and the collection is unchanged.

A new definition is named after its content, `<hint>-<hash>`: the hint is its `title` or `type` (`string-fq7w5uw6`, `object-5gj6djbv`, `schema-...` with neither), the hash that of its JSON. The name stays the same while the subschema does, whatever order the elements are registered in and whatever else the catalog adds, so two exports diff by what changed. A host that hoisted repeats itself can drop its pass.

Breaking: a tool that reads the exported document by path follows the `$ref` in more places than the five shared definitions, for example an element's `label`, which may now be `{ "$ref": "#/$defs/string-..." }`.
