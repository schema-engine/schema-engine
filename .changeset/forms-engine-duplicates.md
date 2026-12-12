---
'@schema-engine/forms': patch
---

`createFormEngine` and `engine.extend` take `duplicates: 'override' | 'error'` for the element, recipe and action lists. `'error'` throws `duplicate-type` for a repeated `$type`; the default stays `'override'`, and the option applies to its call only.
