---
'@schema-engine/actions': patch
---

The dispatcher logs `Action <id> failed` only for a `failed` result. A run that was cancelled on purpose (a debounced run a newer run of the same entry superseded, a run `cancel()` aborted, or one the `signal` of its dispatch or an unmount aborted) is not a failure and logs nothing, so typing in a form with a debounced `auto_save` no longer prints a warning for each superseded save.
