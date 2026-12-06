---
'@schema-engine/forms': minor
'@schema-engine/forms-radiant': patch
---

Send files and nested values from the built-in `submit` action. It turned every non-file object into JSON text, so a drop zone's files arrived as `"[{}]"` and were lost. The action now sends the form's one wire format, `formDataEntries` (exported from `@schema-engine/forms`), the same entries the Forms Radiant native post sends: a nested value has a dotted name, a row an indexed one, a list of plain values or files repeats its name, and a `Date` is its ISO text. A boolean follows the native checkbox: `true` is `'on'` and `false` sends nothing. `null` and an empty list or object send nothing, since `FormData` cannot carry them.

Breaking: a server that parsed the JSON text reads the entries instead. Before, `{ address: { street: 'Main' }, interests: ['a', 'b'], agreed: true }` was sent as the multipart fields:

```
address={"street":"Main"}
interests=["a","b"]
agreed=true
```

After:

```
address.street=Main
interests=a
interests=b
agreed=on
```

The metadata the action adds follows the same rule: `__metadata.totalFormTime` and the rest, not one JSON entry.

A 2xx answer is now a success whatever its body. The action read every success as JSON, so a 204 or a text answer failed the submission. `onSuccess` and the result's `data` get the parsed body when its content type is JSON, its text otherwise, and `undefined` when there is none.

A failed submission also reads `application/problem+json` and any other `+json` error body: its message is the body's `error`, `message` or `detail` (the RFC 9457 explanation, as `fromProblemDetails` reads it), else the HTTP status. Only `application/json` was read before.

Forms Radiant's native post now sends a `Date` value as its ISO text; it sent nothing for one before.
