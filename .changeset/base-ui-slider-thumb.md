---
'@schema-engine/forms-react': patch
---

The Base UI slider's thumb is now described by the field's description and error, marked invalid, and focused by a failed submit and `setFocus`. It renders Base UI's own parts instead of your `ui/slider`, so copy the slider again to get the fix.
