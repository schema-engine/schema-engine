---
'@schema-engine/forms-radiant': minor
---

`FormRenderer` and `se-form-renderer` take an optional `messages` setting that translates the text no config holds, such as clear and remove buttons, the number steppers, the hidden "Required" of a required checkbox group (`messages.required`) and the drop zone prompts. A drop zone now formats file sizes with `Intl.NumberFormat` in `messages.locale`, so `1.00KB` reads `1.00kB`.
