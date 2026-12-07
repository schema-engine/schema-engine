---
'@schema-engine/forms': minor
---

Breaking: `phone-input` now checks the E.164 shape by default: the core `phone` rule is its default rule, so a `phone-input` without rules refuses a value such as `555 1234` on the server and in the browser, with or without a widget. An optional field left empty still passes, a `phone` rule on the element takes the default's place and reports once, and a host's `phone` registration (the copy-in widgets' `libphonenumber-js` check) replaces the core rule. `rules: []` does not remove the default rule. To migrate a form that should not block on the number, add a `phone` rule with `severity: 'warning'` to the element; to drop the check for every `phone-input`, register your own `phone` rule without `defaultFor`.

The `phone` rule, default or written by the author, ignores spaces, dashes, dots and brackets before it checks E.164, so `+49 30 1234567`, `+49-30-1234567` and `+49 (30) 1234567` pass, and the value is stored and submitted as typed. A number without `+`, with letters, or with too few or too many digits is still refused. `defaultCountry` stays an open string that only the widget reads, as a `libphonenumber-js` region code such as `'DE'`.

Every `phone-input` now requires an international number, starting with `+` and the calling code: a national number such as `030 1234567` is refused, and `rules: []` does not remove the default rule. `international` only chooses how the widget shows the number: a widget that shows the national format must still write the `+` form.
