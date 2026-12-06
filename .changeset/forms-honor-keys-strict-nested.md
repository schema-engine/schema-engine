---
'@schema-engine/forms': minor
'@schema-engine/forms-radiant': minor
---

The objects an element config holds refuse a key they do not declare, as the element itself does since `BaseFieldSchema` became strict: a choice option (`ChoiceOptionSchema`) and a constraint report it as `forms/unknown-element-key` (`{ type, key }`) at that key, and so does the element's `grid`, which reported Zod's `unrecognized_keys` before. A step's constraints share the constraint schema and refuse an unknown key with Zod's `unrecognized_keys`. The exported JSON Schema of an option and a constraint says `additionalProperties: false`.

Breaking: a config with such a key no longer validates; remove or rename the key. Before, `{ "value": "a", "label": "A", "lable": "A" }` in `options` and `{ "field": "plan", "operator": "in", "value": ["pro"], "values": ["team"], "$type": "show" }` in `constraints` parsed, and the extra key was dropped. After, `validateForm` refuses each at `options.0.lable` and `constraints.0.values`.

Forms Radiant honours `readOnly` on its text controls and slider: the text controls of `input`, `textarea`, `number`, `masked-input` and `input-otp` are read-only (a read-only code also ignores a paste), and a `slider` ignores changes while its thumbs stay focusable (`aria-readonly`), where before the key did nothing. Its other controls honour it too: see the read-only changeset of `forms-react` and `forms-radiant`. Breaking: its `se-input-otp` host names the characters a slot takes `allowedCharacters`, as the element config does, in place of `pattern`, so markup that set `pattern` on it sets `allowedCharacters`.

The shadcn registry's `input-otp` block reads `allowedCharacters`, as its README documents: `numeric` (the default) takes digits only and asks for a numeric keyboard, `alphanumeric` takes letters and digits. Before, it took any character whatever the config said; copy the block again to get the fix.
