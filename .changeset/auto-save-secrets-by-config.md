---
'@schema-engine/forms': minor
---

`auto_save` and `gtm_event` now decide what is secret from the form config, not from key names: an `input` with `inputType: 'password'`, or any element with the new `sensitive: true` key, is never stored or sent, at any depth (groups, dotted names, rows of a list), and a custom action gets the same answer from `context.omitSensitive(values)`. To upgrade, add `sensitive: true` to each element that held a secret under a name with `password`, `secret` or `token` (such a name is no longer dropped, so `tokenCount` is saved now), and give a hand-built action context an `omitSensitive` function. Check: search your configs for fields named like those that are not password inputs.
