---
'@schema-engine/forms': minor
---

The `reset` action no longer lists `resetToDefaults`, and a `confirmMessage` that nothing can show is refused when the form is parsed.

`resetToDefaults` was accepted and ignored: `false` behaved like `true`, because the container has one reset, back to its defaults. The option is gone, and so is the second argument of `formResetPlugin`'s `resetForm`. A leftover `resetToDefaults` on an entry is dropped when the entry is parsed.

`formResetPlugin` defaulted `confirm` to `() => false`, so an entry with a `confirmMessage` was cancelled as "Reset cancelled by user" although no user was asked. Without a `confirm`, the registration's schema now refuses `confirmMessage`: parsing reports an issue at `confirmMessage`, and the JSON Schema export lists the key as forbidden. `createBrowserActionRegistrations` still passes `window.confirm`.

A config whose `confirm` is only known at run time (`confirm: options.confirm`, a function or `undefined`) is accepted too and returns a registration of either schema; a config that names `confirm` as a function or leaves it out keeps its one schema.

Breaking: drop `resetToDefaults` and the second argument of `resetForm`, and give `formResetPlugin` a `confirm` wherever an entry sets `confirmMessage`.

Before:

```ts
formResetPlugin({ storage, resetForm: (context, resetToDefaults) => context.form.reset() });
// { $type: 'reset', confirmMessage: 'Clear the form?' } parsed, and every run was cancelled
```

After:

```ts
formResetPlugin({
	storage,
	confirm: (message) => window.confirm(message),
	resetForm: (context) => context.form.reset(),
});
// { $type: 'reset', confirmMessage: 'Clear the form?' } needs the confirm above; without it, parsing reports an issue at confirmMessage
```
