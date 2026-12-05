---
'@schema-engine/forms': minor
---

Add the form triggers `field_focus` and `field_commit`, fired by the forms runtime for the whole form from the container's field events and never attached to an element. The action context carries `field: { path, value, previous, valid, source }` (typed `FormActionField`, which `@schema-engine/forms` exports): `previous` is the value when the user arrived, `source` is `'user'` or `'program'` (focus the form moved itself), and `valid` is whether the committed value passes the field's rules, known once a rule still pending at the commit has settled (`undefined` on `field_focus`). The check runs the field's rules once more for the commit, silently: an asynchronous rule is called again and a debounced rule's delay applies before `field_commit` runs, whether or not the action reads `valid`; an entry whose `fields` do not name the field costs nothing. Both take `debounce`, and the lane of their runs is the field path, so fields never wait on each other. `FormActionTriggerSchema`, `FormActionTriggerOptions` and the JSON Schema export list both. `field_commit` fires only for a visit that changed the value: a write with no visit (`setValue` from code, a reset, a row command, hydration) is never a commit, and a renderer that does not report focus to the container fires neither trigger. A field trigger answers for the actions of the step that was current when the visit began, so a field that Next unmounts commits to its own step and a path that two steps hold answers with the step the user was in.

```ts
// { $type: 'save_field', triggers: [{ trigger: 'field_commit', debounce: 300 }] }
// runs 300 ms after the user leaves a field they changed, and reads context.field
```

Before, an entry could only react to a field through `form_change`, which carries no field and fires per keystroke:

```ts
// { $type: 'save_field', triggers: [{ trigger: 'form_change', debounce: 800 }] }
```
