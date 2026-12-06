---
'@schema-engine/forms': patch
---

The `masked-input` value declaration refuses a value that does not fill its mask (a slot left empty, a character that does not fit its slot, a separator out of place), with `params: { mask }`. A half-filled masked input is now an error on its field, and `submissionSchema` refuses the value on a server. `maskedInputFieldValue` takes the element's `mask`, `definitions` and `unmask`.
