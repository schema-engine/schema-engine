---
'@schema-engine/forms': patch
---

An error thrown by a `runtime.subscribe` listener or by `onChange` is now logged instead of thrown, so it no longer leaves a validation waiting for a derived answer, keeps other listeners from hearing, or surfaces as an unhandled rejection.
