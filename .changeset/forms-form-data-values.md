---
'@schema-engine/forms': patch
---

Adds `formDataValues(engine, config, formData)`, the inverse of `formDataEntries`. A server that receives a native form post uses it to decode the text entries into the values the form declares, with an issue at each field whose text cannot be its value.
