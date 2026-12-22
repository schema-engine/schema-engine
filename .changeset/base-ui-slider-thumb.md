---
'@schema-engine/forms-react': patch
---

The Base UI slider's thumb is now described by the field's description and error, marked invalid, focused by a failed submit and `setFocus`, and shows a focus ring; `autoFocus` works in it and in the Radix slider. Copy the slider again to get the fix: it now comes with a slider primitive that renders Base UI's or Radix's own parts, so style that file (in Base UI it no longer renders your `ui/slider`).
