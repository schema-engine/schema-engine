---
'@schema-engine/forms': minor
---

The `masked-input` contract keeps one pattern grammar that every renderer implements the same way: slots `0`, `a`, `*` and your `definitions`, `\` escapes, `{text}` fixed text that is part of the unmasked value, and non-nested `[...]` optional sections. A `mask` outside it, such as a slot character inside braces (`+{380}`) or a backtick, is rejected. The value is always text.

- `unmask: 'typed'` is removed: on a pattern mask it gave the unmasked text, so use `unmask: true`.
- `lazy`, `overwrite` and `placeholderChar` are removed and ignored if a document still sets them. `lazy: false` showed the template while typing, and with `unmask: false` it could put placeholder characters such as `_` in the submitted value; that no longer happens. `overwrite: true` replaced characters instead of inserting them; typing now always inserts.

If you installed the shadcn masked input, update its source with `shadcn add` again: the installed wrapper still reads the removed keys.
