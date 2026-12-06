---
'@schema-engine/forms': minor
---

Add `setValues(values)` to the form state container: it replaces every value with a whole tree, such as the JSON body a browser posted, as `setValue` replaces one branch. It makes the rows the tree's arrays hold, with ids, so a server no longer has to write a posted body key by key, which `setValue('rows.0.name', …)` refused before row 0 existed. A key with a reserved segment, at any depth, is not written: `setValues` returns it as `{ path, reason: 'reserved-segment' }` (`FormValueRefusal`) instead of throwing, so a server can answer it as a validation result.

Breaking for a container of your own that implements `FormStateContainer`: add `setValues`. The conformance suite checks it.

Before:

```ts
container.setValue('rows.0.name', 'a'); // throws: 'rows' has 0 rows
```

After:

```ts
const refused = container.setValues({ rows: [{ name: 'a' }] }); // []
container.getSnapshot().rowIds.rows; // one id, for the row it made
```
