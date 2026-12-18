---
'@schema-engine/forms-radiant': patch
---

A field of a lazy registration is now read-only and reported to the form as a `loadPending` issue until its widget arrives, so a form no longer submits around it; a chunk that fails turns it into `loadFailed`, as before. The submission alert shows the result of a submission that ended before its chunk arrived.
