---
'@schema-engine/forms-radiant': minor
---

The package has no third-party runtime dependency: `libphonenumber-js`, `imask` and `country-flag-icons` are gone, and it needs `@ecopages/radiant-ui` 0.7.2 or later.

The masked input is built on Radiant UI's masking. It works from the first keystroke, with no library download, and keeps every digit and the caret when you type in the middle of a value. Its placeholder, when you set none, is the pattern with `_` for each slot. The `masked-input` contract narrows to one pattern grammar, so the options `lazy`, `overwrite` and `placeholderChar` and `unmask: 'typed'` are gone (see the `@schema-engine/forms` release note).
