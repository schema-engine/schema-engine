---
'@schema-engine/forms': minor
---

The `masked-input` contract is for fixed-width codes such as card numbers, card expiry and postcodes. Its `mask` is slots `0`, `a`, `*` and your `definitions`, `\` escapes and plain separators, which are never part of the unmasked value. The value is always text.

- `{...}` fixed text and `[...]` optional sections are no longer accepted: an unescaped `{`, `}`, `[` or `]` is rejected with an issue on `mask`. A backtick is now a plain separator. To migrate, use plain separators; move a leading code such as `+7` into the label or a separate field; use `phone-input` for phone numbers, and `input` plus validation for an IBAN or any value whose length varies.
- A mask with a line feed or carriage return, escaped or not, produces an issue on `mask`: a single-line input cannot hold it, so a renderer would have shown less than the pattern says.
- A mask without slots produces an issue on `mask`. Each definition key must be one Basic Multilingual Plane character. Use a different key, such as `X`, for a slot whose key was a supplementary Unicode character. Supplementary characters can still be plain separators.
- `unmask: 'typed'` is removed: on a pattern mask it gave the unmasked text, so use `unmask: true`. With `unmask: true` the value holds the slot characters and no separators.
- `lazy`, `overwrite` and `placeholderChar` are removed and ignored if a document still sets them. `lazy: false` showed the template while typing, and with `unmask: false` it could put placeholder characters such as `_` in the submitted value; that no longer happens. `overwrite: true` replaced characters instead of inserting them; typing now always inserts.
- The example config and the element description are a card number, not an IBAN.

If you installed the shadcn masked input, update its source with `shadcn add` again: the installed wrapper still reads the removed keys, and the new one no longer needs the `imask` package.

Editing preserves generated separators, and a selection, deleted or cut, removes only the slot characters it covers. Unmasked defaults fill slots directly. Changing the pattern or its definitions in the copied React input reports the new value when it changes.
