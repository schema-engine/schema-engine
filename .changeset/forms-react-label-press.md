---
'@schema-engine/forms-react': minor
---

Pressing the label of a control of the field you are in is one visit, not a blur and a second focus. The browser takes focus off the control for as long as the press lasts and gives it back when the label's click ends, so the form used to hear a blur (and run blur validation and a `field_commit` entry) the moment the label was pressed. The form now holds the leave of a press that started on a label whose control is inside the field's `focusProps` root until the press ends, and drops it when focus comes back to the field. A label that is bound to no control that takes focus (a group's label) leaves nothing to come back to, so pressing it is still a leave.
