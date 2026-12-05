---
'@schema-engine/forms-react': minor
---

A window or tab focus loss is no longer a leave: tabbing away from the browser and back is one visit to the field, with no blur and no second focus, so blur validation and a `field_commit` action wait until the user really leaves. A `focusout` with no `relatedTarget` while its target is still the document's active element is the window losing focus, which is how Radiant UI's focus-within controller reads it too. The active element is read in the tree the target belongs to, so a form rendered in a shadow root, where `document.activeElement` is the host, reads it the same way.

A field that unmounts while the user is in it now tells the form it was left (a blur to the container, at the path its row has by then, only when the container still has the visit, with what its native control said of the value the user left, so a `validity` of a `field_commit` entry judges that value), so the container never keeps a visit on a field that is gone and its commit is published; a removed row is still skipped, because the container already dropped that visit.
