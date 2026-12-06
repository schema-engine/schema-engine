---
'@schema-engine/forms-react': patch
---

Fix how a field's visit is reported in a few edge cases:

- In a form rendered inside a shadow root, the first move into a field from an element of that shadow root that is no field (a button, a link) now enters the field. Before, the field had focus but the form heard no focus. A field the browser focused before React hydrated a form inside a shadow root is now entered when the form mounts.
- A field that blurs after a row operation by code (`move`, `swap`, `remove`, `insert`) but before React renders the rows again is left at the path its row has now. Before, the row that took its old path was marked touched and the visit stayed open.
- In a form rendered into an iframe from the parent page (a portal), moving between two controls of one field, or switching to another window or tab, no longer blurs the field.
- `setFocus` called from a component's mount effect reports the focus with source `'program'`, as it does after mount. Before, it reported `'user'`.
- A focused field removed in the same render in which another field takes focus (an `autoFocus` control) is left as a removed field: the form checks the value it left with what its control last reported about it, and its `onBlur` is not called, since it is gone.
