---
'@schema-engine/forms': patch
---

A list past its `maxItems` now reports that one issue and reads no row, a list within it reports the issues of its first 50 rows that have an error and then one `rowsNotReported` issue that says how many were left out, and a list of choices longer than its options is one issue, in the submission schema and in `validateFormValues`, so a very large submission cannot exhaust memory with one issue per row. The form state container keeps what it knew of the rows `validateFormValues` leaves out (`skipped` in its outcome).
