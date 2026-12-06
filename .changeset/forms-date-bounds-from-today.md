---
'@schema-engine/forms': minor
---

Add the `minDate` and `maxDate` validation rules, which bound an ISO date by today: `{ $type: 'maxDate', offset: -1 }` is a date in the past, `{ $type: 'minDate', offset: 1 }` from tomorrow, and `{ $type: 'maxDate', offset: -18, unit: 'years' }` at least 18 years ago. `offset` is a whole number (0 when absent) of `unit`s (`days`, the default, `months` or `years`), and both bounds are inclusive. Today is the calendar date in the rule's `timeZone`, an IANA name, and in UTC when it sets none, so the browser and the server agree; an unknown `timeZone` fails the form config with `forms/invalid-time-zone`. A month or year offset clamps the day to the last of its month, so 29 February minus 18 years is 28 February. An empty value passes, and so does a value that is not an ISO date, which the `date` rule reports. The issue's `params` are `{ min }` or `{ max }`, the ISO date of the bound, with `offset` and `unit`.

A host that keeps a list of every rule type, such as a message catalog checked against the engine's rules, adds `minDate` and `maxDate` to it.
