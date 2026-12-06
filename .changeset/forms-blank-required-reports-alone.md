---
'@schema-engine/forms': patch
---

On a required field that holds only whitespace and invisible characters, format rules (the `string` and `date` categories, such as `email` or a trimming `minLength`) skip that text, as they skip an empty field, so they report nothing beside `required`, whatever the order of the rules. Rules of other categories, such as `async`, still check it. A field without `required` still checks it, so `email` rejects `'   '` and a `minLength` with `trim` rejects ten spaces.
