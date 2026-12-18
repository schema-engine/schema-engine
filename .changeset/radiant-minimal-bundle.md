---
'@schema-engine/forms-radiant': minor
---

A Radiant app now ships less code: the helpers each element module carried are shared, so the minimal app (one input, one select, one submit button) is smaller. The new `@schema-engine/forms-radiant/registrations/lazy` entry adds `lazySchemaFormRegistrations` for an app that registers every element: the eight widgets with a host of their own load together on first use, so a form that renders one downloads all eight. Existing exports are unchanged.
