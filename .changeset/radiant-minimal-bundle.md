---
'@schema-engine/forms-radiant': minor
---

A Radiant app now ships less code: the helpers each element module carried are shared, so the minimal app (one input, one select, one submit button) is smaller. The new `@schema-engine/forms-radiant/registrations/lazy` entry adds `lazySchemaFormRegistrations` for an app that registers every element: the eight widgets with a host of their own load together on first use, so a form that renders one downloads all eight. A field whose widget has not arrived is read-only and blocks the submit, and the form reports it with a `loadPending` issue, or a `loadFailed` one if the chunk does not load, with the host's tag in `params.tag`; word both in your `formatIssue`. Existing exports are unchanged.
