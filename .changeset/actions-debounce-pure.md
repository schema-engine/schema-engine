---
'@schema-engine/actions': patch
---

`debounceSchema` is marked pure and the package is built without minifying, so an app that does not import the schema does not bundle it.
