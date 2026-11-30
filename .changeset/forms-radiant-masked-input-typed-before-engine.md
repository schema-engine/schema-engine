---
'@schema-engine/forms-radiant': patch
---

Text typed into a server-rendered `masked-input` before its script loads reaches the form whichever of the elements upgrading and the engine being bound comes first. Bound after the upgrade, which is the usual order in an app, the container's value used to overwrite the text. The host now marks the text it kept as `:state(restored)`, which is how Radiant UI tells a form-associated control holds a value the form did not write, so the field publishes it as the visitor's change when it registers.
