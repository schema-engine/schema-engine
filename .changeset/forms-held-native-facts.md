---
'@schema-engine/forms': patch
---

`reportNative` takes an optional `{ held: true }` for a fact a host owns itself, such as a widget that has not loaded: the control's own report of validity no longer withdraws it, and the published conformance suite now checks that a container keeps the two apart.
