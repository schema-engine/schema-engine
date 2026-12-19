---
'@schema-engine/forms': patch
---

Fix: an engine with no derivation registered now refuses a field `defaultValue` written as a reference (`{ $from }`) with `forms/unknown-derivation` at its `$from`, instead of reading it as a literal object default that the field drops without a word.
