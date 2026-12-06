---
'@schema-engine/forms': minor
---

The `masked-input` value declaration refuses a value that does not fill its mask (a slot left empty, a character that does not fit its slot, a separator out of place), with `params: { mask }`. A half-filled masked input is now an error on its field, and `submissionSchema` refuses the value on a server. Breaking: `maskedInputFieldValue(config)` needs the element's config, with its `mask` (and `definitions` and `unmask` when it sets them), where the argument was optional.
