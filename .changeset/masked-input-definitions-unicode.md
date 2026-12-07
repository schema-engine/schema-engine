---
'@schema-engine/forms': minor
'@schema-engine/forms-radiant': patch
'@schema-engine/forms-react': patch
---

A `masked-input` `definitions` source is read as a Unicode-mode regular expression (the `u` flag), as the built-in `a` slot is, by the config check, the value check (`fitsMask`), the Radiant widget and the shadcn registry's masked input. `{ "A": "\\p{Lu}" }` now takes `Ä` and refuses `a`, `1` and `-`, so `Ä-12` for the mask `A-00` passes in the browser and in a strict submit, where before it was refused as `valueMismatch`. Copy `mask-format.ts` again to get the fix in the registry's widget. A `RegExp` passed to the registry's `MaskedInput` keeps its own flags.

Breaking: a source that compiles only without the `u` flag, such as `\-` outside a class or `\_`, now fails `validateForm` with `forms/mask-definition` (reason `not-regex`) on its key, instead of reaching a widget. To migrate, write the definition as a Unicode-mode regular expression: drop the needless escape (`-` for `\-`), or put the character in a class (`[\-]`).
