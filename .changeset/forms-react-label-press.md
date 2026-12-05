---
'@schema-engine/forms-react': minor
---

Pressing the label of a control of the field you are in is one visit, not a blur and a second focus. The browser takes focus off the control for as long as the press lasts and gives it back when the label's click is handled, so the form used to hear a blur (and run blur validation and a `field_commit` entry) the moment the label was pressed, and on a touch screen the mouse events of a tap come after its `pointerup`. The form now holds the leave of a press inside the field's `focusProps` root, or on a label whose control is inside it, until the press settles: one task after its click, or at the next `pointerdown`, `keydown`, `focusin` or window blur, as Radiant UI's fields do. It drops the leave when focus comes back to the field, and a press that gets no click stays one visit until the next of those. A label that is bound to no control that takes focus (a group's label) leaves nothing to come back to, so pressing it is still a leave.
