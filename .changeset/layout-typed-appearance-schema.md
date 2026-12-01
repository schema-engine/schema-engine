---
'@schema-engine/layout': patch
---

`createAppearanceSchema` takes a `LayoutTheme` and types its output as the theme's pick, so a parsed document's `appearance` needs no cast or hand-written copy of the axes.

```ts
import { createAppearanceSchema, createLayoutTheme, type BuiltInAppearanceAxes } from '@schema-engine/layout';

const theme = createLayoutTheme();

// Before: the schema was built from `theme.appearance` and parsed to `{ [x: string]: 'compact' | ... | undefined }`.
// After: pass the theme; the output is `AppearanceInput<BuiltInAppearanceAxes>`.
const Appearance = createAppearanceSchema(theme);
```

Passing the axis registry (`theme.appearance`) still returns the strict object schema it did, typed by axis name only, so `z.extend` and `.shape` keep working on it.
