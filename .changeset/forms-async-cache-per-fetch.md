---
'@schema-engine/forms': patch
---

Fix the `async` rule serving one engine's cached answer to another. The answer cache was one per process, keyed by `url` and payload, so an engine whose `fetch` refuses or allowlists was served an answer another engine's `fetch` produced, without calling its own. Each `fetch` now has a cache of its own: an engine built with `createFormEngine({ fetch })` or a CSRF policy reads only answers its `fetch` produced, and engines on the global `fetch` share one cache.
