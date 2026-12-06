---
'@schema-engine/forms': minor
---

A form action's `triggers` take items: a trigger name, or an object `{ trigger, ...options }` for a trigger that takes options. An option a trigger does not take is a validation issue at that option (`['actions', 0, 'triggers', 1, 'debounce']` for `debounce` on `form_submit`). The JSON Schema export of an action lists each `triggers` item as a trigger name or an object with that trigger's options, written from the same definition `validateForm` checks. An action whose schema exports itself (any library with Standard JSON Schema) gets the same `id`, `$type`, `enabled` and `triggers` keys, so a closed schema for its own arguments no longer rejects them. The root of such a schema must be an object (`type: 'object'` or `properties`, with no `$ref`, `anyOf`, `oneOf`, `allOf`, `not` or `if` at the root and no `$id` of its own, and no keyword the entry does not carry over: `minProperties`, `maxProperties`, `propertyNames`, `unevaluatedProperties`, `dependentRequired`, `dependentSchemas` and `dependencies` would be dropped from the entry, which would then accept what parsing rejects). It moves, as it is, to the definition `action-arguments`, and the entry holds the envelope keys with a reference to each property of the moved copy, so a closed object stays closed and a recursive schema (`next: { $ref: '#' }`) keeps its nested levels free of the envelope. Any other root (a root `$ref`, a union, a combinator, a type that is not `object`, an `$id` of its own, a keyword of the root the entry cannot carry) is refused at export with a `RegistryError` with code `'action-arguments-not-an-object'`, naming the action and what its root is: make the root of the action's schema an object. Parsing and dispatching the action are unaffected, only the JSON Schema export refuses.

Breaking: the parsed `triggers` of an action config hold items, so code that read them as names changes, and an action whose schema's root is not an object no longer exports to JSON Schema. `FormActionConfig` is now the parsed shape; an action an author writes, with trigger names, is the new `FormActionInput`, which `FormConfig` and `FormStep` take. Authoring an action with names in a form config is unchanged.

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
