---
'@schema-engine/forms-react': patch
---

The React registry's masked input no longer renders in a loop when it is required, and an invalid submit keeps it, with its focus and its text. The primitive set its ref on every render (`useImperativeHandle` without a dependency list), so the field registry unregistered and registered the control each time and a required, empty input reported its `valueMissing` fact away and back on every commit. The field also remounted the input on every submit (a `key` on `submitCount`, kept from the react-hook-form binding to show a reset value), which dropped the focus an invalid submit gave it. `MaskedInput` now takes `value`, the form's value, and formats a value it did not report itself, so a reset or a value set from code shows without a remount. Copy `masked-input.tsx` and `form-masked-input.tsx` again to get the fix.
