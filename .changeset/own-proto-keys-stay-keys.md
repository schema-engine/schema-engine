---
'@schema-engine/forms': patch
'@schema-engine/actions': patch
'@schema-engine/layout': patch
'@schema-engine/registry': patch
---

An own `__proto__` key in a JSON config (as `JSON.parse` gives it) now stays a key wherever the config is copied, and never becomes the prototype of the copy. Before, `validateForm` turned such a key in a `defaultValue` into the prototype of the normalized default, so the default was refused and the form started without it. The same could happen to an action entry, whose own schema then read fields from that prototype, to a recipe view merged over its slot defaults, and to a JSON Schema the registry rewrites. The key itself is still never a value of the form: a path segment of `__proto__` is reserved.
