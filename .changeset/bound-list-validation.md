---
'@schema-engine/forms': patch
---

A list past its `maxItems` now reports that one issue and reads no row, and a list within it reports the issues of its first 50 rows (or items of a choice list) and then one that says how many were left out, in the submission schema and in `validateFormValues`, so a very large submission cannot exhaust memory with one issue per row.
