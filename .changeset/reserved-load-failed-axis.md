---
'@schema-engine/forms': patch
---

An appearance axis can no longer be named `load-failed`: the Radiant renderer writes `data-se-load-failed` on a widget whose chunk did not load, so the name joins the reserved ones.
