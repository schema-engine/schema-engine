---
'@schema-engine/forms': patch
---

Two config defaults that reach one field now resolve by one rule, and the config is never refused for it. The default closer to the field is used: a field's own `defaultValue` beats the key for it in its group's `defaultValue`, its list's `defaultValue` rows or its list's `initialValues`, and the other keys of those still apply. Of two at the same distance, such as one name with a default in two steps, the first in document order is used, key by key, where the last used to win. The application's `defaultValues` still beat every config default. A warning names each field and the config key of both defaults (`'billing.plan': steps.0.elements.0.elements.0.defaultValue over steps.0.elements.0.defaultValue`).

Other results this changes:

- A field declared before a group with a `defaultValue` that covers it (a dotted `billing.plan`, or the same group in an earlier step) keeps its own default and its siblings', where the group's `defaultValue` used to replace them.
- The `defaultValue` of a group inside another group overrides the outer group's key for it key by key, where it used to replace it whole.
- A new row of a list starts from a child's own `defaultValue` where its list's `initialValues` used to win for that key.
- In a row, a group's `defaultValue` or a list's `defaultValue` rows no longer replace the defaults of the fields inside them, as outside a list, and a list inside a row gets its child defaults in every row a closer default gives it.
- A row child with a dotted name (`a.b`) nests its value (`{ a: { b } }`), as its field path does, where a new row used to hold the flat key `'a.b'`.
