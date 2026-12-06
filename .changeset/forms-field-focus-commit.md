---
'@schema-engine/forms': minor
---

Add `focus(path, { source })`, `getFocusedPath()` and `subscribeFieldEvents(listener)` to the form state container, so a renderer can tell a runtime which field the user is in and when a field's value was committed.

A renderer reports `focus` once when the user enters a field (`source: 'program'` when the form moved focus itself) and `blur` once when they leave it; a `focus` of another path ends the visit before it exactly as `blur` does. `blur` compares the value with the one at focus, the way `dirty` compares with the defaults, and `subscribeFieldEvents` publishes `{ type: 'focus', path, source }` and, when the value changed, `{ type: 'commit', path, value, previous, source }`. A `setValue` outside a visit, a reset, a row command, `sync` or hydration is never one. The events are not part of the snapshot, and a `focus` or `blur` issued from a listener runs once the command that notified it is done, and until then follows its row as the open visit does (a row operation moves it, a removed row or a reset drops it). `getFocusedPath()` is where the open visit is now (it moves with its row, and is none once a reset or a row operation ends it), for a host that mirrors the visit. `FormFieldEvent` and `FormFieldSource` are exported from `@schema-engine/forms/state-container`, and the conformance suite checks the new commands.

This adds three members to `FormStateContainer`, so a container of your own (one that passes `formStateContainerConformance`) must implement them. `createFormStateContainer` and the renderers need no change.

Before:

```ts
container.setValue('email', value);
container.blur('email');
```

After, for a host that reports focus:

```ts
container.focus('email', { source: 'user' });
container.setValue('email', value);
container.blur('email');
```
