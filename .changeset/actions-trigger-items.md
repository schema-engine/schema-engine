---
'@schema-engine/actions': minor
---

A trigger item is a name or an object `{ trigger, ...options }`, so the options that say when an entry runs have a home. `parseActions` returns every item as an object, and `ParseActionsOptions.triggers` is now a record from trigger name to the Standard Schema of its options (or `null` for a trigger without options) instead of a list of names. An option the trigger's schema does not keep is an issue at that option (`[0, 'triggers', 1, 'debounce']`), and a second item for the same trigger in one entry is an issue at the second item (`['save', 'save']` parsed before). A registration's `defaultTriggers` take the same items. When an entry has no `triggers`, they are checked against the same schemas and become the `triggers` of the parsed entry, with each schema's option defaults and transforms applied (`[]` when the registration has none), so a parsed entry always carries its trigger items and the dispatcher matches only those. `ParsedAction` now requires `triggers`.

Breaking: `ParseActionsOptions.triggers` takes a record instead of a list of names, and code that reads the `triggers` of a parsed entry reads items, not names. `ActionConfigBase['triggers']` is now `readonly TriggerItem[]`; what an author writes is the new `ActionConfigInput`, with `TriggerInput` items. `ActionMetadata['defaultTriggers']` holds `TriggerInput`s.

Before:

```ts
parseActions(registry, input, { triggers: ['save', 'submit'] });

const config: ActionConfigBase = { id: 'a', $type: 'notify', triggers: ['save'] };
action.triggers?.includes('save');
```

After:

```ts
parseActions(registry, input, { triggers: { save: null, submit: null } });

const config: ActionConfigInput = { id: 'a', $type: 'notify', triggers: ['save'] };
action.triggers?.some((item) => item.trigger === 'save'); // a parsed entry holds items
// ParsedAction: action.triggers.some((item) => item.trigger === 'save'), never undefined
```
