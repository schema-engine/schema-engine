---
'@schema-engine/forms-react': patch
---

A field whose config has no `id` now gets one React generates, the same on the server and in the browser, so its label, description and error belong to its own control instead of sharing `undefined-error` with every other such field; fields you copied and your own widgets get it with the package, and `fieldProps.id` is now always a string. Copy the Radix or React Aria number field, and in a React Aria app the select, date picker, date range picker and drop zone too, again only if your configs add, change or remove an `id` while the form is on the page.
