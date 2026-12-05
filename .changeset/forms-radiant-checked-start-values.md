---
'@schema-engine/forms': patch
'@schema-engine/forms-radiant': patch
---

A Forms Radiant form rendered on the server no longer shows a default that the browser then drops: a field's `defaultValue` naming a disabled option, a `defaultValues` entry the field refuses, or the `minItems` rows seeded from such a child default. The server render and its hydration payload start from the same checked values as the form runtime. `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists.
