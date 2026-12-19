---
'@schema-engine/forms-radiant': minor
---

A Radiant app ships less code. The new `@schema-engine/forms-radiant/registrations/lazy` entry exports `lazySchemaFormRegistrations`, which loads the nine widgets that have a host of their own together on first use, and `loadLazyElements` for a server to await; until a widget arrives its field is read-only and blocks the submit with a `loadPending` issue (`loadFailed` if the chunk fails, the host's tag in `params.tag`), so word both in your `formatIssue`.
