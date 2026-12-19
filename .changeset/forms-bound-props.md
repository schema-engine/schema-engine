---
'@schema-engine/registry': minor
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

An element may bind a prop to a derivation: `defineStatic` and `defineInput` take `bindable`, a form writes `{ $from, path? }` where the key takes a literal, and both renderers give `render` the resolved prop and a `derived` map of its held result, using `resolveBoundProps`. A listed key the schema requires or does not declare is not bindable (a document that binds it is `forms/unbindable-key`), building an engine refuses a bindable key the engine owns with the new `RegistryError` code `invalid-bindable`, a bound element without a non-empty `id` is the issue `forms/bound-without-key`, a derivation nothing reads is warned of once as `forms/unread-derivation`, an asynchronous derivation that only elements taking no part read is not asked (`idle` with reason `hidden` until it takes part, unless it already answered the same inputs), and `selectFieldTakesPart` from `@schema-engine/forms/state-container` says whether a field takes part in the form.
