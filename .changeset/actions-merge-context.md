---
'@schema-engine/actions': minor
---

`ActionDispatcher` takes `mergeContext(replaced, next)`, which combines the context of a debounced run replaced before it finished with the context of the run that replaces it. Without it a debounced item keeps only the newest dispatch's context, so what the runs before it carried is lost; with `mergeContext` a domain can add them up. One rule: a run still waiting, a run that fired and is queued behind an earlier run of its lane, and a run in flight that a newer run aborts pass their context on. A run that finished, and one that a `cancel()` aborted, pass nothing on, and the next run starts with its own context.

```ts
const options: ActionDispatcherOptions<Context, 'save'> = {
	onResults,
	mergeContext: (replaced, next) => ({ ...next, paths: [...replaced.paths, ...next.paths] }),
};
```
