---
'@schema-engine/layout': patch
---

A theme derives its breakpoints and track counts from one `grid.tracks` declaration, and a grid follows it with `columns: 'tracks'`, so spans clamp to the tracks a width really has. `tracks` is `{ min, gap, counts }`: each breakpoint starts at `n * min + (n - 1) * gap` for its count `n`, and a grid has one track below `sm`. In media mode the derived widths hold when the root font size is the browser default, since a media query resolves `rem` and `em` against the browser's initial font size and not the `html` font size; a page that changes the root font size uses `query: 'container'`. `tracks` and `breakpoints` cannot be combined (a type error, and a throw), `min` and `gap` share one unit (px, rem or em, since the widths are never converted), `min` is longer than zero and a count never falls below the one before (each of these throws), `gap` is a static length (the largest gap the grid renders), and a grid that sets a number or `'auto'` keeps that meaning.

```ts
import { createLayoutTheme } from '@schema-engine/layout';

// Before: hand-built breakpoint widths, and a matching `columns` ladder on every grid.
// After: one declaration.
const theme = createLayoutTheme({
	grid: { tracks: { min: '6rem', gap: '0.5rem', counts: { sm: 5, md: 7, lg: 9, xl: 11, '2xl': 13 } } },
});
const grid = { columns: 'tracks', gap: 'compact' } as const;
```

A grid with `columns: 'tracks'` under a theme that declares no `tracks` stays at one track, and `gridTracksIssues(grid, theme.grid)` reports it.
