---
'@schema-engine/forms-react': patch
---

The Base UI select no longer changes the form's value when its list of options changes: it wrote an empty value, restored the default over a pick, or dropped held values of a multiple select. Copy the select and the multiple select primitive again to get the fix.
