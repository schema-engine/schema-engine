---
'@schema-engine/forms-react': patch
---

A controlled field reads its control's native validity again after each `onChange`, even one that keeps the value. A component that sets its own custom validity in an effect, such as React Aria with `validationBehavior="native"`, no longer keeps the form invalid until the user leaves the field.
