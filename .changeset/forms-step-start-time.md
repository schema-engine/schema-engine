---
'@schema-engine/forms': minor
---

Time the current step from when the runtime entered it, and add `metadata.stepTime` to the action context. `metadata.stepStartTime` was set when an action first read the context on a step, so a step no action watched reported the read time, or the form's start, instead of when the step began. The runtime now records the start when the current step changes, a reset back to the first step included. `metadata.stepTime` is the milliseconds since then, and the `submit` action sends it as `__metadata.stepTime`. The `gtm_event` action, which spreads the metadata into its data-layer event, carries `stepTime` and the corrected `stepStartTime` too.

`stepTime` is optional in `BuilderActionBaseContext['metadata']`, so a context built by hand (a test of an action) need not set it; the runtime always sets it, and a reader without it can use `Date.now() - stepStartTime`.

Before, with Next pressed at 4 s and the form submitted at 9 s, with no action run before the submit:

```
__metadata.stepStartTime=<form start>
__metadata.totalFormTime=9000
```

After:

```
__metadata.stepStartTime=<form start + 4000>
__metadata.stepTime=5000
__metadata.totalFormTime=9000
```
