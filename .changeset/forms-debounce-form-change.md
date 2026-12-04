---
'@schema-engine/forms': minor
---

`form_change` takes `debounce`, and `auto_save` uses it: it now answers `{ trigger: 'form_change', debounce: 800 }` by default, so it saves once the user stops changing values instead of on every change, and a slower earlier save can no longer land after a newer one. `AutoSaveStorage.save(key, data, options?)` receives `options.signal`, which aborts when a newer save supersedes the run or the form is reset.

The runtime starts pending debounced work before `step_leave`, before `form_submit_start` and when the form unmounts, without waiting for it (a slow save never blocks Next, and the entry's lane keeps the order), drops it on a reset, and reports its result to `onActionResults` under `form_change`. The JSON Schema export lists `debounce` on the `form_change` item, and `FormActionInput` types the actions an author writes.

Before:

```ts
const storage: AutoSaveStorage = { save: (key, data) => remote.put(key, data), load, remove };
// auto_save wrote on every change; saves could settle out of order
```

After:

````ts
const storage: AutoSaveStorage = {
	save: (key, data, options) => remote.put(key, data, { signal: options?.signal }),
	load,
	remove,
};
// auto_save writes 800 ms after the last change; set `triggers: ['form_change']` on an entry to save on every change
``` `auto_save` and `form_submit` rethrow the `AbortError` of their own signal, also one from another realm, so the run is cancelled and not a failure.
````
