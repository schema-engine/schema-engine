---
'@schema-engine/forms': patch
---

Fix the exported JSON Schema of an action whose own schema refers to its root from one of its definitions: `#` and `#/properties/...` inside `$defs` or `definitions` pointed at the entry with the engine's keys, so a nested level asked for `id` and `$type`. They now point at the action's arguments, as the same references in its properties do.
