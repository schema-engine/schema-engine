---
'@schema-engine/forms': minor
---

A form action's `triggers` take items: a trigger name, or an object `{ trigger, ...options }` for a trigger that takes options. A form trigger takes no options yet, so an option on an item is a validation issue at that option (`['actions', 0, 'triggers', 1, 'debounce']`). The JSON Schema export of an action lists each `triggers` item as a trigger name or an object with that trigger's options, written from the same definition `validateForm` checks.

The parsed `triggers` of an action config hold items, so code that read them as names changes. Authoring an action with names is unchanged.

Before:

```ts
action.triggers?.includes('form_submit');
```

After:

```ts
action.triggers?.some((item) => item.trigger === 'form_submit');
```
