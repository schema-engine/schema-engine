---
'@schema-engine/forms-radiant': patch
---

`defineControlField` from `@schema-engine/forms-radiant/primitives` draws your own markup around the Radiant UI control of a `select`, `combobox`, `radio`, `checkbox-group` or `slider`, in a custom element of your own that holds the value the element declares. Calling it again with the same tag and `control` replaces the markup, so a saved file takes effect in development.
