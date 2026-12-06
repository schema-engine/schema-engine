---
'@schema-engine/forms': patch
---

A `required` rule with `severity: 'warning'` no longer makes its field required. It reports its warning and never refuses a submission: the submission schema and `ValuesOf` keep the key optional, so `''` is accepted and skips the value schema; a `require` constraint still adds the blocking rule; and `isFieldRequired` returns `false`, so Forms React and Forms Radiant show no required marker and no `aria-required`. `engine.validateElement` refuses a duplicate element id among the element and its children, at the second occurrence and with the code `forms/duplicate-element-id`, as `validateForm` does across a form.
