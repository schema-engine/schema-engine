---
'@schema-engine/forms-radiant': patch
---

The number element renders its default as the `value` attribute of its input, so the default is the input's step base when there is no `min`: a default of 1.5 with `step: 1` no longer leaves an untouched field blocked by a native step mismatch, on the server and after hydration.

Text typed into a server-rendered `masked-input` before its script loads is kept: it is read through the mask and published to the form instead of being overwritten by the server's value.

A field follows a rename of its control's `name` attribute and applies the constraints of the new path, and it keeps its constraint bookkeeping per control, so a control that replaces another keeps its own authored `disabled`.
