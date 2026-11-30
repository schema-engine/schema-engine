---
'@schema-engine/forms-radiant': patch
---

The number element renders its default as the `value` attribute of its input, so the default is the input's step base when there is no `min`: a default of 1.5 with `step: 1` no longer leaves an untouched field blocked by a native step mismatch, on the server and after hydration.

Text typed into a server-rendered control before its script loads is kept, as Radiant UI 0.8.1 adopts it: the form publishes it as the visitor's change instead of overwriting it with the server's value. A `masked-input` reads it through the mask first.

A field applies the constraints of the new path when its control is renamed, which Radiant UI 0.8.1 applies at once, and it keeps its constraint bookkeeping per control, so a control that replaces another keeps its own authored `disabled`.
