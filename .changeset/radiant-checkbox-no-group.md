---
'@schema-engine/forms-radiant': patch
---

The Radiant checkbox no longer loads the checkbox-group element, so a form with a single checkbox and no group ships about 7 KB less minified JavaScript (the first load of `lazySchemaFormRegistrations` drops by 7,352 bytes).
