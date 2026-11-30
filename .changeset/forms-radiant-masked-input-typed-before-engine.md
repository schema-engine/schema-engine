---
'@schema-engine/forms-radiant': patch
---

Text typed into a server-rendered `masked-input` before its script loads reaches the form when the engine is bound after the elements upgrade, which is the usual order in an app: the host keeps the text until the form's container holds it, instead of the container's value overwriting it. Bound before the upgrade, it was already published.
