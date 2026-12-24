---
'@schema-engine/forms-react': patch
---

A field whose config has no `id` now gets one React generates, the same on the server and in the browser, so its label, description and error belong to its own control instead of sharing `undefined-error` with every other such field. Copy the registry's input fields, and its number field and drop zone primitives, again to get their labels linked too, and in your own widgets build ids from `fieldProps.id`, now always a string, instead of `config.id`.
