---
'@schema-engine/layout': patch
---

`createLayoutTheme` takes `tokens`: token values set on axis values of the theme, keyed by axis and then value, and compiled into the theme's own scoped stylesheet after the axis tokens. A theme retunes a token of an axis without redefining the axis and without writing a selector keyed on the theme id by hand. An axis or value the theme does not have is a type error and throws, and so is a property that is not a token of the overridden value itself (a CSS hook such as `--se-space-compact`, or a token only another value of the axis declares, would reach a theme nested inside through inheritance; a value that should isolate a token declares it). The tokens are part of the theme id, and a theme without them keeps the id it had.

```ts
import { createLayoutTheme } from '@schema-engine/layout';

// Before: a hand-written rule keyed on the theme id, next to theme.css.
// const rule = `[data-se-theme="${theme.id}"] [data-se-size="compact"]{--se-space:0.375rem;}`;
// After: the theme compiles it.
const theme = createLayoutTheme({
	tokens: { size: { compact: { '--se-space': '0.375rem' } } },
});
```

The layout docs add a recipe that writes `theme.css` to a static file at build time.
