---
'@schema-engine/forms': patch
---

`submissionSchema` leaves out an array whose rows hold no value, such as one whose only child is a static element, whose children are all static or that has none: it no longer accepts any row and returns it as submitted, and its JSON Schema has no property for it. `ValuesOf`, which typed those rows `never`, leaves it out too.
