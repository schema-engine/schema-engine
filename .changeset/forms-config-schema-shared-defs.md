---
'@schema-engine/forms': minor
---

Define the subschemas every element shares once in the JSON Schema export. `generateFormConfigSchema()` wrote an element's `grid` (with each of its six breakpoints) and its `constraints` in full in every element, which made most of the document: three default elements exported as 103 KB. They are now definitions, referred to by `$ref` wherever they are used: `grid-item`, `grid-item-breakpoint`, `grid-layout` (the form's and a step's `grid`), `grid-layout-breakpoint` and `constraint`. The same three elements export as 37 KB, and all 18 default elements as 70 KB instead of 416 KB. References take the form each target uses (`$defs`, `definitions`, an `allOf` around a `$ref` with a sibling), and the document accepts exactly what it did. `generateJSONSchemaCollection()` lists the five as entries, as it lists `validation-rule`.

Breaking: a tool that reads the exported document by path follows the `$ref`, and code that walks `generateJSONSchemaCollection().schemas` expecting only registration ids (`element:`, `action:`, ...) meets the five new entries.

Before:

```json
"element:input": { "properties": { "grid": { "description": "Grid positioning configuration", "type": "object", "properties": { "area": { ... } } } } }
```

After:

```json
"element:input": { "properties": { "grid": { "description": "Grid positioning configuration", "$ref": "#/$defs/grid-item" } } },
"grid-item": { "type": "object", "properties": { "area": { ... } } }
```
