---
'@schema-engine/forms': patch
---

Adds `constraintHolds(condition, values, fieldPath?)` and the `ConstraintCondition` type, so a host can evaluate one condition with the operators of a form's own constraints instead of keeping a copy of the evaluator.
