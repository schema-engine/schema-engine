---
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

The submit button now applies its `style` and `grid` config, in the registry component (re-add it to get the fix) and in Forms Radiant. In Forms Radiant an element with `constraints` no longer gets the block margins of its `grid` config twice, so a custom element that does not apply `grid` to its own host gets none.
