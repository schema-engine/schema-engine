---
'@schema-engine/actions': minor
---

`dispatch` reports an action that the `signal` passed to it aborted before it started, with the new status `skipped`: a stand-in result (`success: false`, `shouldContinue: true`, `cancellationRequested: true`) with the action's `actionId`, `sequenceIndex` and `groupIndex`, whose handler never ran. It covers the entries after the one in flight when the abort came, and a group member still waiting for its lane. Before, those actions had no result, so a caller could not tell an abort that cut a dispatch short from a dispatch that had run everything.

A caller that must run again what an abort cut off runs the `cancelled` results (a handler that threw an `AbortError` after the abort) and the `skipped` ones, and nothing else: a handler that returned is `succeeded` or `failed` whatever `cancellationRequested` says, so it has run. A dispatch whose signal is already aborted when it is called still resolves to `[]` and asks no `accept`, and an entry that a `shouldContinue: false` stopped still has no result.

```ts
// Before: [a, b, c] aborted while a ran resolved to [a]
const results = await dispatcher.dispatch({ actions, trigger: 'save', context, signal });
// After: a ran, b and c did not start
// [{ actionId: 'a', status: 'succeeded' }, { actionId: 'b', status: 'skipped' }, { actionId: 'c', status: 'skipped' }]
const again = results.filter(({ status }) => status === 'skipped' || status === 'cancelled');
```

Breaking: `ActionDispatchResult['status']` gains `'skipped'`, so a `switch` over it needs a case for it, and a consumer that reads `results.every(({ success }) => success)` after aborting a dispatch now sees the skipped actions as unsuccessful: leave them out first when they do not count.
