---
'@schema-engine/forms': minor
---

Keep an `async` rule's `extraPayload` from replacing the field's value. A key `value` or `dependsOn` in `extraPayload` overwrote the value the field holds or the dependency values the rule resolved, so the endpoint checked the authored constant instead of what the user typed. `validateForm` now refuses such a key, and a dotted name under either (`dependsOn.email`, which a `GET` query sends under the same name), at `rules.<n>.extraPayload.<key>`; a rule built without `validateForm` drops the key, for every method. Rename the key in `extraPayload` and read it under its new name on the server.
