---
'@schema-engine/forms': patch
---

Fix two `async` rules on the same URL reading each other's verdict. The cache held a verdict keyed by `url` and payload only, so a rule with another `expectedResponse` or `message` was served the verdict the first rule's options produced, and rules with another `method` or `headers` shared an answer to a request they never made. The cache now holds the endpoint's answer, keyed by method, URL, headers and payload, and each rule reads it by its own options, so rules that make the same request still share one request. Debounced rules of one field that replace each other share the answer the same way.
