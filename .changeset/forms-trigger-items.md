---
'@schema-engine/forms': minor
---

A form action's `triggers` take items: a trigger name, or an object `{ trigger, ...options }` for a trigger that takes options. An option a trigger does not take is a validation issue at that option (`['actions', 0, 'triggers', 1, 'debounce']` for `debounce` on `form_submit`). The JSON Schema export of an action lists each `triggers` item as a trigger name or an object with that trigger's options, written from the same definition `validateForm` checks. An action whose schema exports itself (any library with Standard JSON Schema) gets the same `id`, `$type`, `enabled` and `triggers` keys, so a closed schema for its own arguments, also one behind a root `$ref`, no longer rejects them. The keys are added to the entry only: a recursive schema (`next: { $ref: '#' }`) keeps its nested levels free of them, and an open object stays open for `io: 'output'`.

The parsed `triggers` of an action config hold items, so code that read them as names changes. `FormActionConfig` is now the parsed shape; an action an author writes, with trigger names, is the new `FormActionInput`, which `FormConfig` and `FormStep` take. Authoring an action with names in a form config is unchanged.

Before:

```ts
const send: FormActionConfig = { id: 'send', $type: 'submit', triggers: ['form_submit'] };
action.triggers?.includes('form_submit');
```

After:

```ts
const send: FormActionInput = { id: 'send', $type: 'submit', triggers: ['form_submit'] };
action.triggers?.some((item) => item.trigger === 'form_submit');
```
