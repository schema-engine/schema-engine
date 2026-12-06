---
'@schema-engine/actions': minor
---

New `isAbortError(error)`: whether an error is an `AbortError`, read by `name` and never by `instanceof Error`, so one made in another realm (an iframe) counts. The dispatcher uses it to report an action that throws one after its signal aborted as `cancelled`; an action that catches its own errors calls it to rethrow that one.
