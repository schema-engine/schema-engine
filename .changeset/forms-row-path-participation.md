---
'@schema-engine/forms': patch
---

Fix `resolveParticipation` ignoring the constraints of an element named like a row path, such as `people.0.company`, which it resolved as `people.0.0.company`.
