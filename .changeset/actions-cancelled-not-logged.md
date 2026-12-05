---
'@schema-engine/actions': patch
---

The dispatcher logs `Action <id> failed` only for a `failed` result. A `cancelled` run (a group member a sibling's stop aborted, a run the `signal` of its dispatch aborted, a debounced run a newer run of the same item superseded, or one `cancel()` aborted) is not a failure and logs nothing, so typing in a form with a debounced `auto_save` no longer prints a warning for each superseded save.
