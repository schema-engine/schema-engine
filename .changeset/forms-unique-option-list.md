---
'@schema-engine/forms': patch
---

The value of a `select` or `combobox` with `multiple`, and of a `checkbox-group`, holds each option once: `engine.submissionSchema` refuses a list that repeats a value with an issue at the list, and its JSON Schema says `uniqueItems: true`.
