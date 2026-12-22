---
'@schema-engine/forms-react': patch
---

The slider's thumb is now described by the field's description and error, marked invalid, focused by a failed submit and `setFocus`, takes `autoFocus` and shows a focus ring, as far as the Base UI, Radix and React Aria ports each lacked it, and a `max` of 0 is no longer read as 100. Copy the slider again to get the fix: it now comes with a slider primitive that renders its library's own parts, so style that file; your `ui/slider` is no longer used.
