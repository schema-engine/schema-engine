---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

A field's `defaultValue` may be bound to a derivation: the field holds the result until the user changes it, `reset` brings back the latest one, an explicit check or submit waits for it, and the snapshot and `toHydration` list the fields the user has taken over in `owned`; in an engine with derivations, a `defaultValue` object with a `$`-prefixed key that is no reference is now `forms/malformed-reference`, and `bindable` may no longer list `defaultValue`. The submission JSON Schema marks a `readOnly` field `readOnly`, and the agent tool no longer writes one.
