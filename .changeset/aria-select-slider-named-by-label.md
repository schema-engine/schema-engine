---
'@schema-engine/forms-react': patch
---

The label of a field now names the select and the slider of the React Aria port. A React Aria `Select` is named by its value, which hid the label's `for`, and React Aria logged a missing-label warning; the select now passes the label's id (`<id>-label`, set through the new `labelId` of `FieldGroup`) as `aria-labelledby`, so the trigger's name is its value followed by the label. The slider sets `aria-label` to the label's text, since React Aria names its thumb from the slider's own label. The registry sources are copied into apps, so copy the React Aria `form-select` and `form-slider` elements and the shared `field` primitive again.
