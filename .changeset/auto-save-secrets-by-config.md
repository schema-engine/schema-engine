---
'@schema-engine/forms': minor
---

`auto_save` and `gtm_event` now decide what is secret from the form config, not from key names: an element with `inputType: 'password'`, or any element with the new `sensitive: true` key, is never sent by `gtm_event` and not stored by `auto_save` (unless its entry sets `includeSensitive`), at any depth (groups, dotted names, rows of a list), and a custom action gets the same answer from `context.omitSensitive(values)`. Breaking: `GTMTracker.pushFormEvent` is removed, since it had no config to decide from; use the `gtm_event` action, or `GTMTracker.push` with values you chose. To upgrade, add `sensitive: true` to each element that held a secret under a name with `password`, `secret` or `token` (such a name is no longer dropped, so `tokenCount` is saved now), and give a hand-built action context an `omitSensitive` function. Check: search your code for `pushFormEvent`, and your configs for fields named like those that are not password inputs.
