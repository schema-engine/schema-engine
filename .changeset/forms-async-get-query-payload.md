---
'@schema-engine/forms': patch
---

Fix an `async` rule with `method: 'GET'` never sending the value. A GET request had no body and nothing in its URL, so the endpoint never received `value`, `dependsOn` or `extraPayload` and answered the same for every input. A GET rule now sends the payload as query parameters on its `url`, in the form's one wire format, the entries the `submit` action sends (`formDataEntries`): a nested key has a dotted name (`dependsOn.email=...`, `filter.active=on`), a row of a list of objects an indexed one, and a list of plain values repeats its name (`tags=a&tags=b`). `true` is `on`, and `false`, `null` and an empty object or list send nothing; an endpoint that must tell those apart uses another method, which still sends a JSON body. A parameter the URL already has under a payload key, or a dotted name under one, is replaced, even when that key sends nothing.
