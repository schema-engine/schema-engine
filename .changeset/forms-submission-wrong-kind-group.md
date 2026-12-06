---
'@schema-engine/forms': patch
---

Fix a submission turning a value of another kind at a group's name, such as a `Date`, into an empty object that the submission schema then accepted. It now reaches the schema as it is, which refuses it.
