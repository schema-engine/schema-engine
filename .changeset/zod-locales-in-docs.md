---
'@schema-engine/registry': patch
'@schema-engine/layout': patch
---

The registry README, the registry and layout agent skills and the `resolve` option documented in the registry's types no longer read zod's `core` or `locales` namespace as a value: they import `$ZodType` from `zod/v4/core`, so an app that copies them does not bundle every zod locale.
