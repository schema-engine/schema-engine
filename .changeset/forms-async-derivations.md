---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

A derivation may now answer with a promise when it says `async: true` (the types check the declaration against what `derive` returns, and the engine schedules it before it calls `derive`, never before the form is mounted, where it is `idle` with the new reason `unmounted`): the engine holds it as `pending` with its last answer while a request runs, drops the answer of a run that newer inputs overtook, honours `debounce`, and keeps up to 32 answers per derivation for the session. Its `fetch` reaches the page's own origin and the new `derivationOrigins` option of `createFormEngine`, which `extend` adds to, and an unlisted origin is an `error` with the issue type `originRefused`. A settled answer notifies `runtime.subscribe` listeners, and both debuggers follow it. `runDerivation` takes `origins` and returns a promise for a derivation declared `async: true`, always.
