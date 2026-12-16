---
'@schema-engine/forms': patch
'@schema-engine/forms-radiant': patch
---

A form rendered again after the server refused its post can now show the server's errors. Pass them by field path as `serverErrors` beside `snapshot`. A Radiant server render prints each one in its field and marks the control invalid, so a visitor with JavaScript off reads it, and the container then holds them as server errors that clear when the field is edited. `createFormStateContainer` and `createFormRuntime` take the same option.
