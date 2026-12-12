---
'@schema-engine/forms-radiant': patch
'@schema-engine/forms-react': patch
---

Pressing the label of a drop zone or a one-time code now focuses its control and no longer ends the field visit, and the label names it. In `forms-radiant` the drop zone's label binds its file input, which carries the only control id, and the one-time code's label binds its first slot and names the group. In the React registry the drop zone's button takes the field's `id`, `ref`, `aria-invalid` and `aria-describedby`, so its label binds it, `setFocus` and a failed submit focus it, and it says when it is invalid; the text it shows (the instructions or the chosen files) describes it, so a chosen file is still announced. Copy the `drop-zone.tsx` primitive again to get the fix.
