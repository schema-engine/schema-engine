---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

A new config no longer clears what the user typed. When `FormRenderer` (React or Radiant) receives a new config or engine while the form is in use, as in a live editor or builder, the new form keeps each value the user changed wherever the new config still has a field at the same path with the same `$type`. A list keeps its rows, and their ids, by the same rule. A removed field is dropped. A new field, a field whose `$type` changed and a field the user never changed start from their defaults, so an edited `defaultValue` shows. A kept value the new field cannot hold, such as a select option that is gone, starts from its default too; a value only the new rules refuse is kept, and validation reports it. Dirty is measured against the new defaults, touched marks and errors start empty, and a wizard stays on its current step when the new config still has a step with its id. When the values changed, `onChange` and one `form_change` action, with the changed paths in `changed`, report it.

Breaking: a new config no longer starts a fresh form. To start one for each config, as before, give the form a new identity: a `key` on `FormRenderer` in React (`<FormRenderer key={config.id} ... />`), a new `se-form-renderer` element in Radiant.

`createFormRuntime` takes `previous`, the runtime the new one replaces, which is how both renderers do it. In Radiant, new `defaultValues` still start a fresh form.
