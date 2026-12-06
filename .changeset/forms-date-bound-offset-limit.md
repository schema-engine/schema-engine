---
'@schema-engine/forms': minor
---

Breaking: the `offset` of `minDate` and `maxDate` is at most 100000 either way. A larger one made the rule throw on every check, past the dates JavaScript holds. A bound past the year 9999 or before the year 0 is now written whole in the issue's `params`, in the expanded ISO form (`+012026-06-15`), where it was cut to `+012026-06`. To migrate, keep `offset` within 100000 `unit`s.
