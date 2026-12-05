---
'@schema-engine/forms': patch
'@schema-engine/forms-radiant': patch
---

A Forms Radiant form rendered on the server no longer shows a `defaultValues` entry that the browser then drops, such as one naming a disabled option. The server render and its hydration payload start from the same checked values as the form runtime. `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists.
