---
'@schema-engine/forms-react': patch
---

The Base UI slider's thumb is now described by the field's description and error, marked invalid, focused by a failed submit and `setFocus`, and shows a focus ring; `autoFocus` works in it and in the Radix slider. Copy the slider again to get the fix: the Base UI one renders Base UI's own parts instead of your `ui/slider`, so move your slider styles to the copied file.
