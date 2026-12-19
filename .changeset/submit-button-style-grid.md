---
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

The submit button now applies its `style` and `grid` config, in the registry component (re-add it to get the fix) and in Forms Radiant.

In Forms Radiant, a submit button with both `constraints` and a block margin in `grid` gets that margin twice, as other constrained elements do.
