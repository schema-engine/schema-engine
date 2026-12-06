---
'@schema-engine/forms': patch
---

Fix an `async` rule with `cacheTTL: 0` reading cached answers for five minutes, the default. `0` now reads no cached answer, and an answer it caches is fresh for no other rule.
