---
'@schema-engine/layout': patch
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': minor
---

Layout gives every renderer one helper for the attributes and styles of an element on a grid. `gridElement(theme, role, config)` returns `{ className, attributes, style, styleText }` for a `container` (the wrapper a `query: 'container'` theme measures), a `grid`, an `item`, or an `item-container` (an item that is also the container its own grid is measured against), and `cssVariablesToText` writes custom properties as the text of a `style` attribute. `elements` of `getGridVariables` is optional, since only named widths need it. Both forms renderers write their step grids, child grids, grid containers and field hosts through it, and the per-renderer copies are gone. forms-react adds `useLayoutTheme()`, the theme of the engine in context.

```tsx
import { gridElement } from '@schema-engine/layout';

// Before: classes, data-se-theme and the variables written by hand for each element.
// After:
const grid = gridElement(theme, 'grid', { grid: { columns: 2 } });
const item = gridElement(theme, 'item', { grid: { span: 'all' } });
<div className={grid.className} {...grid.attributes} style={grid.style}>
	<div className={item.className} {...item.attributes} style={item.style} />
</div>;
```

Breaking in forms-radiant: the third parameter of `mergeFieldGridHost(grid?, style?, theme?)` is the layout theme, no longer its id, because the helper reads the theme to write the host. It also returns the host's grid `className` (`se-grid-item`, and `se-subgrid` for a host that sets `grid.subgrid`), so a custom element puts it beside its own classes instead of writing `GRID_ITEM_CLASS` itself.

```ts
// Before
mergeFieldGridHost(grid, style, engine.getLayout().id);
// After
const host = mergeFieldGridHost(grid, style, engine.getLayout());
// <div class={`se-form-field ${host.className}`} data-se-theme={host.themeId} style={host.style} />
```
