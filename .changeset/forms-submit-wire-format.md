---
'@schema-engine/forms': patch
'@schema-engine/forms-radiant': patch
---

Send files and nested values from the built-in `submit` action. It turned every non-file object into JSON text, so a drop zone's files arrived as `"[{}]"` and were lost. The action now sends the form's one wire format, `formDataEntries` (exported from `@schema-engine/forms`), the same entries the Forms Radiant native post sends: a nested value has a dotted name, a row an indexed one, a list of plain values or files repeats its name, `true` is `'on'`, and `false`, `null` and an empty list or object send nothing, since `FormData` cannot carry them.

A server that read the JSON text reads the entries instead. Before, `{ address: { street: 'Main' }, interests: ['a', 'b'], agreed: true }` was sent as:

```
address=%7B%22street%22%3A%22Main%22%7D  interests=%5B%22a%22%2C%22b%22%5D  agreed=true
```

After:

```
address.street=Main  interests=a  interests=b  agreed=on
```

The action's `metadata` object follows the same rule: `metadata.totalFormTime` and the rest, not one JSON entry.

A 2xx answer is now a success whatever its body. The action read every success as JSON, so a 204 or a text answer failed the submission. `onSuccess` and the result's `data` get the parsed body when its content type is JSON, its text otherwise, and `undefined` when there is none.
