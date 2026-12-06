---
'@schema-engine/forms': minor
---

Define every subschema the form config JSON Schema repeats once. `generateFormConfigSchema()` already wrote the grid, constraint and rule subschemas once; it still wrote every other repeat in full, such as each element's option list and label, text and boolean keys. Every subschema the document would write more than once is now a definition, referred to by `$ref` wherever it was written, when that makes the document shorter. This applies to `io: 'input'` and `'output'` and to `getFormConfigStandardSchema()`. All 18 default elements now export as 47 KB, down from the 70 KB the shared definitions brought them to (`draft-2020-12`, `io: 'input'`; 49 KB from 71 KB for `draft-07`). The document accepts exactly what it did, for every target, and the collection is unchanged.

A new definition is named after its content, `<hint>-<hash>`: the hint is its `title` or `type` (`string-fq7w5uw6`, `object-5gj6djbv`, `schema-...` with neither), the hash that of its JSON. A definition keeps its name while its content is unchanged, whatever order the elements are registered in and whatever else the catalog adds, so two exports diff by what changed; a subschema that lists the elements, such as a container's child union, changes when an element is added, and its name with it. A host that hoisted repeats itself can drop its pass.

Breaking: a tool that reads the exported document by path follows the `$ref` in more places than the five shared definitions, for example an element's `label`, which may now be `{ "$ref": "#/$defs/string-..." }`, and a container's `elements.items`, the union of the elements it accepts, which `replaceChildSlot` wrote in place and which is now a `$ref` when two containers accept the same elements.
