---
'@schema-engine/registry': minor
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

An element may bind a prop to a derivation: `defineStatic` and `defineInput` take `bindable`, a form writes `{ $from, path? }` where the key takes a literal, and both renderers give `render` the resolved prop and a `derived` map of its held result, using `resolveBoundProps`. Building an engine refuses a bindable key the schema requires or does not declare with the new `RegistryError` code `invalid-bindable`, a bound element without a non-empty `id` is the issue `forms/bound-without-key`, a derivation nothing reads is warned of once as `forms/unread-derivation`, and `selectFieldTakesPart` from `@schema-engine/forms/state-container` says whether a field takes part in the form.
