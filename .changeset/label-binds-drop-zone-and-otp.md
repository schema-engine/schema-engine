---
'@schema-engine/forms-radiant': patch
'@schema-engine/forms-react': patch
---

Pressing the label of a drop zone or a one-time code now focuses its control and no longer ends the field visit, and the label names it. In `forms-radiant` the drop zone's label binds its file input, which carries the only control id, and the one-time code's label binds its first slot and names the group. In the React registry the drop zone's label binds the zone's button. Copy `drop-zone.tsx` again to get the fix.
