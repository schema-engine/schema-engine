---
'@schema-engine/forms-react': patch
---

The shadcn registry's masked input no longer renders in a loop when it is required, and an invalid submit keeps its focus and its text. `MaskedInput` now takes `value`, the form's value, and formats a value it did not report itself, so a reset or a value set from code shows without a remount. Copy `masked-input.tsx` and `form-masked-input.tsx` again to get the fix.
