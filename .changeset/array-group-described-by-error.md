---
'@schema-engine/forms-react': patch
---

The group of an array element now names the array's description and error in `aria-describedby`, and its `FieldHint` takes `descriptionProps` and `errorProps` like every other element, so a `minItems` error and the description are read with the array and `aria-describedby` names only elements that exist. The group carries no `aria-invalid`, since its role takes none and its rows are valid fields. The registry sources are copied into apps, so copy the `form-array-elements` element again.
