---
'@schema-engine/forms-react': patch
---

The label of a checkbox group or a radio group now names the group. Its `for` pointed at the group's `id` (a `div`, which a label does not label) or, in the React Aria port's checkbox group, at an id no element carried, so the group had no accessible name. The label takes the id `<id>-label` and has no `for`; the group takes `aria-labelledby` that id. The Radix combobox primitive takes the `id` its field gives it (on its trigger or chips input), so the label of a Radix combobox no longer points at a missing id. The registry sources are copied into apps, so copy the changed ones again: the `form-checkbox-group` and `form-radio` elements (in the React Aria port too) and the Radix `combobox` primitive.
