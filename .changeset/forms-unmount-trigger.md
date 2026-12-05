---
'@schema-engine/forms': minor
---

The runtime fires `form_unmount` once per unmount, and `form_mount` runs again, for the actions an unmount kept from finishing, when it aborted it before it settled.

`form_unmount` is for what must happen when a form goes away, such as saving a draft or reporting an abandoned form. The cleanup of `runtime.mount()` starts the pending debounced runs, which it does not abort, so an entry that debounces `form_change` saves what is left without a `form_unmount` item; then it fires `form_unmount` and aborts the triggers in flight. It is fire and forget: its actions get a signal the unmount does not abort, so a request they start finishes after the form is gone, nothing waits for them, and their results do not reach `onActionResults`. `keepalive` and `sendBeacon` matter only when the page itself unloads, which is not an unmount. The trigger takes no options. React's StrictMode, which mounts, unmounts and mounts a form in development, fires it for that unmount too, and so does a DOM move of a Radiant form in production, which runs the same cleanup (and runs `form_mount` again after the move only if the move caught it before it settled). An entry that reports an abandoned form can therefore report a form that is still on the page, so the receiving end must not read one `form_unmount` as the form being gone for good.

`form_mount` stays once per runtime, but an unmount before its dispatch settled puts back the actions that never started or threw an `AbortError`, so the next mount runs those again and no action whose handler returned (the dispatcher reports each as `skipped`, `cancelled`, `succeeded` or `failed`). Before, StrictMode started the first dispatch, aborted it and dropped its results, and the second mount skipped `form_mount`: a `form_mount` action that fetched prefill data with its `signal` was aborted and never retried, so the form prefilled in production and not in development. The same holds when Radiant moves the element in the DOM. A dispatch that settled, or that a reset aborted, is not repeated.

Before:

```ts
// StrictMode: form_mount started, aborted by the first cleanup, and never run again
// nothing fired when a form went away
```

After:

```ts
{ id: 'prefill', $type: 'prefill', triggers: ['form_mount'] } // under StrictMode, a run the first unmount aborted runs again on the second mount
{ id: 'leave', $type: 'save_draft', triggers: ['form_unmount'] } // runs once per unmount, results not reported
```
