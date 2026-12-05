---
'@schema-engine/forms': patch
---

Read the dotted names of a `gtm_event` action's `includeFormData` as paths. A name such as `address.street` was looked up as a top-level key of the nested values and silently left out; it now sends the value at that path, keyed by the name as written.
