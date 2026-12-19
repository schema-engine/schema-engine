---
'@schema-engine/registry': minor
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

An element may bind a prop to a derivation: list it in `bindable` on `defineStatic` or `defineInput`, write `{ $from, path? }` where the document takes a literal, and `render` receives the resolved prop plus a `derived` map of its result (`resolveBoundProps` does the same in a renderer of your own). `RegistryError` has a new code, `invalid-bindable`, and `bound-id` and `bound-overlay` are now reserved appearance axis names.
