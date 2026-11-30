---
'@schema-engine/forms-radiant': minor
---

The package has no third-party runtime dependency: `libphonenumber-js`, `imask` and `country-flag-icons` are gone, and it needs `@ecopages/radiant-ui` 0.8.0 or later, which needs `@ecopages/radiant`, `@ecopages/jsx` and `@ecopages/signals` 0.15 or later, so the package's peer range for `@ecopages/radiant-ui` rises from `>=0.6.2` to `>=0.8.0` and those for the other three from `>=0.12.0` to `>=0.15.0`.

The masked input is built on Radiant UI's masking. It works from the first keystroke, with no library download, and keeps every digit and the caret when you type in the middle of a value. Its placeholder, when you set none, is the pattern with `_` for each slot. The `masked-input` contract narrows to fixed-width patterns of slots and plain separators, so `{...}` fixed text, `[...]` optional sections, the options `lazy`, `overwrite` and `placeholderChar` and `unmask: 'typed'` are gone (see the `@schema-engine/forms` release note).

Masks require at least one slot, and definition keys must be Basic Multilingual Plane characters. Masked edits preserve the surrounding slot characters and support supplementary Unicode separators. The renderer publishes IME input when composition ends.
