---
'@schema-engine/forms': minor
---

Config defaults that reach one field now resolve by one rule at every level, and the config is never refused for it: the outer default wins. The application's `defaultValues` beat every config default, as before. A container's default beats a field's own `defaultValue` for what it gives: a group's record `defaultValue`, a list's own `defaultValue` rows, the rows an outer default gives a list, and a list's `initialValues`, the record a new row starts from. The field's own `defaultValue` fills only what the container leaves out, in seeded and added rows alike, and gives no warning. Of two defaults at the same level, such as one name with a default in two steps, the first in document order is used, key by key, where the last used to win. A warning names each such field and the config key of both defaults (`'plan': steps.0.elements.0.defaultValue over steps.1.elements.0.defaultValue`).

`checkStartValues(engine, config, defaults)` is new: it returns `{ values, dropped, conflicts }`, the values a form starts with, each default dropped (its `path`, `origin`, `reason` and `message`) and each conflict (the field and the config keys `kept` and `dropped`), and logs nothing. `collectStartValues` is its `values`, with the warnings written from it.

A default the field refuses is now dropped at the deepest path the check knows, never above it. A refused cell of a row goes alone and the rest of the row stays, where the whole list used to be dropped; a refused row of a list of values keeps its place with `''`, the value a new row holds with no default, so the other rows keep their indexes and row ids. The submission schema's partial reports each issue at that path (`tags.1`, not `tags`), and so does the agent tool.

A refused default is not a value: the path starts from the next default in rank, so a group `defaultValue` its field refuses (`'x'`) leaves its fields' own defaults in place, and the second of two defaults at one level applies when the first is refused. The warning names a refused config default once at its template path (`items.a`), not once per seeded row.

Breaking: a form that relied on a field's own `defaultValue` beating its container's, or on the last of two defaults at one level winning, now starts from the other value. Remove the key from the container's default (or its `initialValues`), or keep only the default you want.

Other results this changes:

- A group's `defaultValue` beats the `defaultValue` of a field inside it (`billing.plan`) for the keys it gives, where the field's own used to win; the field's own still fills the keys the group leaves out.
- A field with a dotted name (`billing.plan`) declared after a group whose `defaultValue` gives that key starts from the group's value, where it used to override it.
- The `defaultValue` of an outer group beats the `defaultValue` of a group inside it, key by key, and the inner one fills the keys it leaves out, where the inner one used to replace the outer's whole.
- A list's `defaultValue` rows keep the values they give, where a child's `defaultValue` used to replace them in every row; the child defaults fill the keys a row leaves out.
- In a row, a group's `defaultValue` no longer drops the defaults of the fields inside it: they fill the keys it leaves out, as outside a list.
- A row child with a dotted name (`a.b`) nests its value (`{ a: { b } }`), as its field path does, where a new row used to hold the flat key `'a.b'`.
