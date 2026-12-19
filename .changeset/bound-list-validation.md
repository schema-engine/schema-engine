---
'@schema-engine/forms': minor
---

A list past its `maxItems` now reports that one issue and reads no row, a list within it reports the issues of its first 50 rows that have an error and then one `rowsNotReported` issue that says how many were left out, and a list of choices longer than its options is one issue, in the submission schema and in `validateFormValues`, so a very large submission cannot exhaust memory with one issue per row. The form state container keeps what it knew of the rows `validateFormValues` leaves out (`skipped` in its outcome). Word the new `rowsNotReported` issue (`params.count`, the rows left out) in your `formatIssue`; a list with many failing rows now reports fewer row issues than before, so a test that counts them changes. Check: search your code for a `formatIssue` and for code that reads the issues of a long list, and handle `rowsNotReported` and `skipped`.
