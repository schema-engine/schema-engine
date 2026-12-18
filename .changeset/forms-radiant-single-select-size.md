---
'@schema-engine/forms-radiant': patch
---

An app with single selects and comboboxes no longer ships Radiant UI's tag group element and its reorder code, about 28 KB minified, which only a multiple select or combobox needs to paint chips. Radiant UI 0.8.10 paints the chips of a multiple select or combobox shortly after the element connects, so a test of yours should wait for them.
