---
'@schema-engine/forms': patch
---

Fix an authored `step` rule much finer than a `number` or `slider` element's `step` (`1e-16` against `1`) taking the place of the derived `step` rule. A step rule now stands in for it only when its step is a whole number of the derived steps, at least one.
