---
'@schema-engine/forms': patch
---

`submissionSchema` and `ValuesOf` leave out an object with nothing to submit: the `meta` of a static element named `meta.send` no longer comes back as `meta: {}`, and a named group of only static elements is dropped instead of kept as an empty object. A named container with no children holds no value: `ValuesOf` no longer types it as an empty object. The JSON Schema, and so the agent tool's input schema, has no property for the `meta` object or the group.
