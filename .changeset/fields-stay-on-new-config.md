---
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
'@schema-engine/forms': minor
---

A form that gets a new config keeps the element of every field that is still in the same step and group, so the visitor keeps the focus, the caret and an open popup, and leaving the field still validates and commits it. In React the form no longer remounts, so an effect of an element or of a child of `FormRenderer` does not run again for each config: list what it reads in its dependencies, such as the runtime, or give `FormRenderer` a `key` for a fresh form. `@schema-engine/forms` adds `composeElementKeys` and the runtime's `takeOver()` for renderers and deprecates `composeElementKey`.
