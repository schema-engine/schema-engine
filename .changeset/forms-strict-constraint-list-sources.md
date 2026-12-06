---
'@schema-engine/forms': patch
---

Fix strict `validateForm` reading lists before it knew they were lists. A constraint on the item of a list of values (`tags.tag`) passed, though the list holds the values and the item is no field, and a list of lists was read as a list of records, so `contains` was refused with the wrong reason. Constraint sources are now read with the container kinds the normalized form has, so the first is `forms/unresolved-constraint-source` and the second passes.
