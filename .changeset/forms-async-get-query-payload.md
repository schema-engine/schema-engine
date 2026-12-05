---
'@schema-engine/forms': patch
---

Fix an `async` rule with `method: 'GET'` never sending the value. A GET request had no body and nothing in its URL, so the endpoint never received `value`, `dependsOn` or `extraPayload` and answered the same for every input. A GET rule now sends the value in the URL: the payload becomes query parameters on its `url` (`value=ada`, `dependsOn.email=...`, nested objects and arrays flattened to dotted keys), merged with the query the URL already has, where a payload key replaces a parameter of the same name. Other methods still send a JSON body.
