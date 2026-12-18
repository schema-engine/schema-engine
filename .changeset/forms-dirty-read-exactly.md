---
'@schema-engine/forms': patch
---

The documentation of `context.dirty` now says to read a path as `context.dirty?.[path] === true`, because the map is a plain record and a field named `toString` would find the method of `Object.prototype`, and that every action of a trigger shares one `dirty` map: `form_submit` sees the writes of `form_submit_start`, and `form_submit_success` those of `form_submit`.
