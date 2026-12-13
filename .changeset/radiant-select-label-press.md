---
'@schema-engine/forms-radiant': patch
---

Pressing the label of a Radiant select now focuses its trigger, so it keeps the field's visit instead of ending it. The labels of the select and the checkbox group no longer carry a `for` that names no element: `FieldGroup` passes `labelFor={false}` for them, as for the radio group, and `rui-field` names them with `aria-labelledby`. The minimum `@ecopages/radiant-ui` peer is now 0.8.9, the release with those fixes (ecopages/radiant#880, #887).
