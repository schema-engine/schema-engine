---
'@schema-engine/forms': minor
---

Keep an `async` rule's `extraPayload` from replacing the field's value. A key `value` or `dependsOn` in `extraPayload` overwrote the value the field holds or the dependency values the rule resolved, so the endpoint checked the authored constant instead of what the user typed. `AsyncRuleSchema` now refuses such a key, and a dotted name under either (`dependsOn.email`, which a `GET` query sends under the same name), so `validateForm` reports it at `rules.<n>.extraPayload.<key>` and the validation registry's `check` refuses the rule; a rule that reaches `createSchema` unchecked drops the key, for every method. Breaking: a config whose `extraPayload` has such a key no longer validates. Rename the key in `extraPayload` and read it under its new name on the server.
