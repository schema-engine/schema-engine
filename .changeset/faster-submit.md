---
'@schema-engine/forms': patch
---

Submitting a form is faster, several times so at a few hundred fields. A rule's `signal` is no longer aborted by a newer check of its field once its own check has finished.
