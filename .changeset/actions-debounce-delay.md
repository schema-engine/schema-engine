---
'@schema-engine/actions': patch
---

`debounceDelay(debounce, firstAt, now)` is exported: how long a run waits for quiet, capped by `maxWait` from the first change of a burst, as the dispatcher and the engine of a form wait before a debounced run.
