---
'@schema-engine/forms': patch
'@schema-engine/forms-radiant': patch
---

The Forms Radiant server render starts from the values the form runtime checks, so its markup and hydration snapshot no longer hold a default the runtime drops (a field's `defaultValue` naming a disabled option, a `defaultValues` entry the field refuses, or `minItems` rows seeded from such a child default). `@schema-engine/forms` exports `collectStartValues(engine, config, defaults)`, the values `createFormRuntime` starts its container with, for a renderer that renders a form before its runtime exists.
