---
'@schema-engine/forms': patch
---

Fix five cases where form state, start values or `form_change` drifted from the documented rules:

- A `setValue`, `setValues` or `submit({ values })` that removes the row of the field being visited now ends the visit with no commit, as a row command or a reset does. Before, `getFocusedPath()` still named the removed row, `blur()` of it threw a `missing-row` `FormPathError`, and the next focus fired `field_commit` for the removed row and marked it touched.
- A list padded to `minItems` past the rows `defaultValues` gives now starts its padded rows with a child's own `defaultValue` where the list's `initialValues` holds a key that field refuses. Before, the padded rows lost the key and the child's valid default was reported as dropped.
- A strict `submit()` that an edit overtook, and whose retry ends `invalid`, now lists in `refused` the keys of the values the retry validated, not those of the values from before the edit.
- `form_change` no longer fires with an empty `changed` list when values were edited and put back before `form_mount` settled or while the form was unmounted.
- A group whose only field is hidden or disabled is now empty for a later `is_empty` constraint. Before, it read as holding that field's key.
