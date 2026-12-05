---
'@schema-engine/actions': minor
---

`ActionDispatcher` takes `mergeContext(pending, next)`, which combines the context of a pending debounced run with the context of the dispatch that replaces it. A debounced item kept only the newest dispatch's context, so what the dispatches of its wait carried was lost; with `mergeContext` a domain can add them up. A run in flight is not pending, and the dispatch that supersedes it starts a new wait with its own context. Without the option the newest context is used, as before.

`ActionDispatcherOptions` now takes the context type first, as `ActionDispatcher` does.

Before:

```ts
const options: ActionDispatcherOptions<'save'> = { onResults };
```

After:

```ts
const options: ActionDispatcherOptions<Context, 'save'> = {
	onResults,
	mergeContext: (pending, next) => ({ ...next, paths: [...pending.paths, ...next.paths] }),
};
```
