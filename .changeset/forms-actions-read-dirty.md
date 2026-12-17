---
'@schema-engine/forms': minor
---

Actions read which fields are dirty. The action context has a `dirty` key, the dotted paths whose value differs from the defaults, so a `form_change` action can tell a field the user changed from one that still holds its default. A value an action wrote with `form.setValue` is dirty too, and putting the value back or a reset clears it. `dirty` is required on `FormActionContextFormState` and on a hand-built `BuilderActionBaseContext`.
