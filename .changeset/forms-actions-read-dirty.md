---
'@schema-engine/forms': minor
---

Actions read `dirty` on their context: the dotted paths whose value differs from the defaults, including values an action wrote, shared by every action of a trigger. It is a plain record, so read a path by its own key (`context.dirty?.[path] === true`).
