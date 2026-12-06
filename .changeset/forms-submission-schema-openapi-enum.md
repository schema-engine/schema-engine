---
'@schema-engine/forms': patch
---

Fix the `openapi-3.0` JSON Schema of a submission, which used `const`, a keyword OpenAPI 3.0 does not have: a validator that ignores it read a required checkbox as refusing every value and an optional field as accepting any. For that target the empty values of an optional field and the `false` a required checkbox refuses are now an `enum`, and `null` a nullable string. The draft targets are unchanged.
