---
'@schema-engine/forms': minor
---

A reset fires its own trigger, `form_reset`, once, and is no longer reported as `form_change`. `form_change` now means the values changed by something other than a reset: a field the user edited, a row command, code. The runtime fires `form_reset` from the one place that sees every reset (`container.reset()`, the `reset` action, `useFormContext().reset`, a native reset), with the first step's actions, and drops a pending debounced `form_change`. The `onChange` callback of a renderer and of `createFormRuntime` still fires for a reset that changed the values, since it reports that the values changed.

This fixes the documented auto-save plus reset recipe: `reset` on `form_submit_success` removes the draft and resets the form, and the reset's own `form_change` made `auto_save` write the defaults back under the same key. A save still writing, or still waiting for `shouldSave`, when the reset removes the draft ends first, and a save whose signal aborted while it waited writes nothing, since operations on one key of a storage run in order, so a storage that ignores the `AbortSignal` of its `save` cannot write the draft back either.

The `form_change` context carries `changed`, the dotted paths whose value changed in that update (`['contacts.1.email']`), and an array is listed itself (`contacts`) when its row count changes; a move that keeps the row count lists the paths inside the rows whose values changed. An object is listed itself only when it is added or removed as a whole (`address`, when `address` was absent); a key added to or removed from an object that exists before and after is listed as its own path (`address.line2`). With `debounce`, `changed` lists the paths of every update of the wait, once each, and of every earlier run that the run replaced before it finished. The runtime compares the container's values itself, so a container of your own needs nothing more than `subscribe(listener: () => void)`.

Before:

```ts
// { $type: 'record', triggers: ['form_change'] } also ran when the form was reset,
// and could not tell which field changed
```

After:

```ts
// { $type: 'record', triggers: ['form_change'] } runs for an edit and reads context.changed
// { $type: 'record', triggers: ['form_reset'] } runs once for a reset
// list both triggers to answer both: triggers: ['form_change', 'form_reset']
```
