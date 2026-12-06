---
'@schema-engine/forms': patch
---

Fix `engine.submissionSchema` of a raw config accepting `false` for a required checkbox or switch. It now reads `falseIsUnanswered` from the element's registration, so a raw config refuses `false` as its normalized form does.
