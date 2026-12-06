---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': patch
---

An element config refuses a key its schema does not declare. `BaseFieldSchema` is now a strict object, and `z.extend` keeps it strict, so every default element, the `date` and `date-range` registry elements and every custom element built on `BaseFieldSchema` refuse an unknown key with the config issue `forms/unknown-element-key` (`{ type, key }`) at the key. Before, the key was dropped and did nothing, so a misspelled or wrong-cased key, such as React's `readOnly` where the schema read `readonly`, failed silently. A custom element that wants an open config spreads the shape instead: `z.looseObject({ ...BaseFieldSchema.shape, ... })`. A schema of another library keeps the strictness its author gave it. The exported JSON Schema of each element says `additionalProperties: false`.

Breaking: element keys follow the DOM and React property names. Rename or remove these keys:

| Element        | Before                                                               | After                                                               |
| -------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| every field    | `readonly`                                                           | `readOnly`                                                          |
| `input-otp`    | `pattern: 'numeric' \| 'alphanumeric'`                               | `allowedCharacters` (in the DOM, `pattern` is a regular expression) |
| `checkbox`     | `checked`, `form`                                                    | removed: no renderer read them; the start value is `defaultValue`   |
| `switch`       | `size: 'sm' \| 'md' \| 'lg'`                                         | removed: no renderer read it; use the `size` appearance axis        |
| `masked-input` | `lazy`, `overwrite`, `placeholderChar` (ignored since their removal) | refused                                                             |

Before:

```json
{ "$type": "textarea", "name": "notes", "readonly": true, "lable": "Notes" }
```

`readonly` made the field read-only in Forms React, `lable` was dropped so the field had no label, and `validateForm` reported nothing; an author who wrote React's `readOnly` got an editable field. After, `validateForm` refuses `readonly` and `lable` with `forms/unknown-element-key`; write `{ "$type": "textarea", "name": "notes", "readOnly": true, "label": "Notes" }`.

Forms React reads `readOnly` from the config for the `readOnly` of `fieldProps` (what every control does with it is in the read-only changeset of `forms-react` and `forms-radiant`); `useFormField`'s config type takes `readOnly` in place of `readonly`. Forms Radiant reads `allowedCharacters` for `input-otp`.
