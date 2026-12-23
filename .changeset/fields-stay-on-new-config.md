---
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
'@schema-engine/forms': patch
---

A form that gets a new config keeps the element of every field that is still there, so the visitor keeps the focus, the caret and an open popup, and leaving the field still validates and commits it. In React the form no longer remounts, so an effect of an element or of a child of `FormRenderer` does not run again for each config: list what it reads in its dependencies, such as the runtime, or give `FormRenderer` a `key` for a fresh form. `@schema-engine/forms` adds `composeElementKeys` for renderers and deprecates `composeElementKey`.
