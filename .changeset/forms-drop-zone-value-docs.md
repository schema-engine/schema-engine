---
'@schema-engine/forms': patch
---

The `drop-zone` contract documents what its `File[]` value is for: a native multipart post, where each file travels as a `Blob` entry. It does not survive a JSON body or a hydration, and its JSON Schema describes each file as `{}`. To upload each file first and submit references, register your own `value` and widget under `drop-zone`, as the new "Upload files before submitting" recipe shows.
