---
'@schema-engine/actions': minor
---

The dispatcher runs each parsed entry in a serial lane, and a trigger item can `debounce`. Runs of one entry in one lane never overlap and none is dropped, so an older asynchronous run cannot finish after a newer one. A trigger item with `debounce` (a number of milliseconds, or `{ wait, maxWait }`, each from 0 to 2147483647 with `maxWait` not below `wait`, which `debounceSchema` checks) keeps only its newest pending run in the lane, aborts the run of the same item that is in flight when it fires, and starts after that run settled. The run is detached from the dispatch: its result goes to the new `onResults` option of the dispatcher, and a debounced item inside a group is a `parseActions` issue.

`dispatch` also takes `lane` (a key that splits an entry's lane) and `accept(item)` (a predicate that runs before any wait starts: `true` runs the item, `false` refuses it, and `'supersede'` runs nothing but ends the item's pending or queued debounced run in the lane, as a newer run would), and `hasMatching` takes the same `accept`. `ActionDispatcher` gains `flush()` and `cancel()`. `flush()` starts the pending debounced runs now and frees them, and the debounced runs that already fired, queued or in flight, from the signal of the dispatch that armed them, so that signal's abort does not cut it off; `cancel()` still does. A dispatcher that is shared across runs now holds state, so call `cancel()` when its owner ends.

Breaking: runs of one entry in one lane wait for each other, where they used to overlap. An action that awaits a dispatch reaching its own entry in the same lane waits forever: start that dispatch with `void`, or give it another `lane`.

Before:

```ts
const dispatcher = new ActionDispatcher(registry);
// two dispatches of one entry overlapped, and could settle in any order
void dispatcher.dispatch({ actions, trigger: 'change', context });
void dispatcher.dispatch({ actions, trigger: 'change', context });
```

After:

```ts
const dispatcher = new ActionDispatcher(registry, { onResults: (results, trigger) => report(results, trigger) });
// the second run starts after the first settled; with `debounce` on the trigger item only the newest runs
void dispatcher.dispatch({ actions, trigger: 'change', context });
void dispatcher.dispatch({ actions, trigger: 'change', context });
await dispatcher.flush(); // start the pending debounced runs now; resolves when they settled
dispatcher.cancel(); // when the owner ends
```
