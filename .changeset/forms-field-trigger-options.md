---
'@schema-engine/forms': minor
---

`field_focus`, `field_commit` and `form_change` take `fields`: dotted paths keyed like errors and touched, with `*` for a row index (`contacts.*.email`). A path matches when it and the pattern agree over the shorter of the two: `contacts` covers every field of every row, and `contacts.*.email` matches `contacts.2.email` and also `contacts` and `contacts.2`, which hold that field, so a row added or a composite committed whole reaches the entry. `form_change` matches by its `changed` paths. `field_commit` takes `validity`: `'any'` (the default), `'valid'` or `'invalid'`, which run the entry only when the committed value passes (or fails) the field's rules, after a rule still pending at the commit has settled; a newer commit of the same field supersedes the wait.

The runtime applies `fields` through the dispatcher's `accept` predicate, before any timer, so an edit outside `fields` neither resets a `debounce` nor replaces the run of a matching edit, and `validity` after the check. A commit ends the debounced run of the value it replaced as it arrives (`accept` answering `'supersede'`), before its own check is settled, so a commit that is not valid, or still being checked, never leaves the earlier value to be saved. Before, every action filtered by hand, after the debounce:

```ts
// { $type: 'save', triggers: [{ trigger: 'form_change', debounce: 300 }] }
// and the action ignored every context.changed that was not 'email', so a name edit restarted the 300 ms
```

```ts
// { $type: 'save', triggers: [{ trigger: 'form_change', fields: ['email'], debounce: 300 }] }
// { $type: 'save', triggers: [{ trigger: 'field_commit', fields: ['contacts.*.email'], validity: 'valid' }] }
```
