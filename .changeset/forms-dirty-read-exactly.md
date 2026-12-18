---
'@schema-engine/forms': patch
---

The documentation of the action context now says that `errors` and `dirty` are plain records keyed by dotted path, as the container's snapshot promises, so a field named `toString` reads a method of `Object.prototype` when it has no entry: read a path by its own key, `Object.hasOwn(context.errors, path)` and `context.dirty?.[path] === true`. It also says that every action of a trigger shares one `dirty` map: `form_submit` sees the writes of `form_submit_start`, and `form_submit_success` those of `form_submit`.
