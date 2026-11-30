---
'@schema-engine/layout': patch
---

`createLayoutTheme` takes `hooks`: custom properties set on axis values of the theme, keyed by axis and then value, and compiled into the theme's own scoped stylesheet after the axis tokens. A theme retunes the hooks the built-in `size` axis reads, or overrides a token, without redefining the axis and without writing a selector keyed on the theme id by hand. An axis or value the theme does not have is a type error and throws. The hooks are part of the theme id, and a theme without them keeps the id it had.

```ts
import { createLayoutTheme } from '@schema-engine/layout';

// Before: a hand-written rule keyed on the theme id, next to theme.css.
// const hooks = `[data-se-theme="${theme.id}"]{--se-space-compact:0.375rem;}`;
// After: the theme compiles it.
const theme = createLayoutTheme({
	hooks: { size: { compact: { '--se-space-compact': '0.375rem' } } },
});
```

The layout docs add a recipe that writes `theme.css` to a static file at build time.
