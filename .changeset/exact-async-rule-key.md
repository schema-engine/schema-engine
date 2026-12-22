---
'@schema-engine/forms': patch
---

A custom async rule no longer gives one file's, set's or date's answer to another: values that cannot be told apart exactly are always checked, and still debounced.
