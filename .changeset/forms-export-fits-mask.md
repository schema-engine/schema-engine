---
'@schema-engine/forms': minor
---

Export `fitsMask(value, { mask, definitions, unmask })` from `@schema-engine/forms/default-elements`, beside `maskedInputConfigCheck`: the check the `masked-input` value declaration makes, for a widget of your own that masks the value. `fitsMask('12-3', { mask: '00-00' })` is `false`.
