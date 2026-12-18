---
'@schema-engine/forms': minor
---

Actions read `dirty` on their context: the dotted paths whose value differs from the defaults. A value an action wrote with `setValue` counts, and putting the value back or a reset clears it.
