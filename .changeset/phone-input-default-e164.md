---
'@schema-engine/forms': minor
---

`phone-input` now checks the E.164 shape by default: the core `phone` rule is its default rule, so a `phone-input` without rules refuses a value such as `555 1234` on the server and in the browser, with or without a widget. An optional field left empty still passes, a `phone` rule on the element takes the default's place and reports once, and a host's `phone` registration (the copy-in widgets' `libphonenumber-js` check) replaces the core rule. `defaultCountry` stays an open string that only the widget reads, as a `libphonenumber-js` region code such as `'DE'`.
