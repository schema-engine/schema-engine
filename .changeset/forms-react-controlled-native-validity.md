---
'@schema-engine/forms-react': patch
---

A controlled field reads its control's native validity on an `onChange` that keeps the value, as an uncontrolled field reads every change. A component that sets its own custom validity while the value stays the same, such as a date whose text is not complete yet, no longer keeps a stale verdict, and the form no longer stays invalid until the user leaves the field.
