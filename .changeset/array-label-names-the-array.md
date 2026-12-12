---
'@schema-engine/forms-react': patch
---

The label of an array element now names the array. Its `for` pointed at the array's `id`, which no element carried, so the label named nothing. The label takes the id `<id>-label` and has no `for`, and the box that holds the rows and the add button is a `group` with `aria-labelledby` that id. The registry sources are copied into apps, so copy the `form-array-elements` element again.
