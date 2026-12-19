---
'@schema-engine/forms-radiant': minor
---

`FormRenderer` and `se-form-renderer` take an optional `messages` setting that translates the text no config holds, such as clear and remove buttons, the number steppers and the drop zone prompts (the hidden "Required" of a checkbox group is not one of the keys). A drop zone now formats file sizes with `Intl.NumberFormat` in `messages.locale`, so `1.00KB` reads `1.00kB`.
