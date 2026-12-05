---
'@schema-engine/forms-radiant': minor
---

Radiant fields report one focus and one blur per visit to the form state container, so `field_focus` and `field_commit` actions, blur validation and `touched` follow what the user does. `rui-form` sends `focus(path, { source })` and `blur(path)` through the container it was connected to as it is, with `source: 'program'` for the focus the form moves itself (`focusField`, the first invalid field after a failed submit). A move between the controls of a field, into a popup it owns (a portaled select or combobox list), a press of a label whose control takes focus back or a window focus loss is no leave. A label that is bound to no focusable control is a leave when it is pressed in the field, as the select's, the one-time code's and the drop zone's are today ([#536](https://github.com/schema-engine/schema-engine/issues/536)). The drop zone now focuses its file input when its surface is pressed, so a pointer user enters the field: before, the surface took focus nowhere and a drop zone reported no visit to a pointer user.

This needs `@ecopages/radiant-ui` 0.8.3 or later, which reports the visits; the peer range is now `>=0.8.3`. An app that pins 0.8.2 upgrades it.

Before:

```json
{ "peerDependencies": { "@ecopages/radiant-ui": ">=0.8.2" } }
```

After:

```json
{ "peerDependencies": { "@ecopages/radiant-ui": ">=0.8.3" } }
```
