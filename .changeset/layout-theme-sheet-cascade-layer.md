---
'@schema-engine/layout': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

Put the layout theme sheet in a cascade layer, so your own rules on a grid item win. The sheet a renderer injects at runtime was unlayered, and unlayered styles beat every layered one: a field whose class in `@layer components` made it a flex column became `display: block`, and a button you spanned with `grid-column: 1 / -1` took one track of a 12-column grid. Only the two custom properties `--se-item-display-mode` and `--se-grid-default-column` could change either.

`theme.css` now sits in one `schema-engine` layer, wrapped as `@layer schema-engine { ... }` with no order statement of its own, so a rule of yours wins when it is unlayered or in a layer you list after `schema-engine`. The sheet arrives after your stylesheets, so a host with layers of its own names the layer first in its order statement, after its reset and before its components:

```css
@layer theme, base, schema-engine, components, utilities;
@import 'tailwindcss';
```

`createLayoutTheme({ layer })` names another layer; a nested name such as `components.schema-engine` needs no order statement. A name that is not a cascade layer name throws, and a name other than `schema-engine` is part of the theme id. `theme.layer` is the name.

The sheet sets no `display` on an item any more. `hidden` in `grid.responsive` is a class now, not a custom property: `gridElement` gives the item `se-grid-hide-<slot>` for each width its `hidden` resolves to `true` at, and the sheet sets `display: none !important` in that width range only, so a `display` of yours cannot show a hidden item and a shown item keeps its own `display`. A child of a grid that is not an item takes the grid's default column, so in a grid of named widths it spans the row, as an item with no `width` does; in a grid with a column count it takes the next track, as before.

Forms Radiant: the rules `index.css` gives the renderer's own elements (field hosts, fieldsets, array rows, the drop zone and the masked and OTP inputs) sit in the same `schema-engine` layer; the rules that adjust Radiant UI's own components stay unlayered. The step grid no longer sets `align-items` and `align-content`, and the fieldset no longer sets its block margins or column gap, so the grid config of a step and of a fieldset applies. Forms React: the field host context carries the classes `gridElement` gives an item, so `useFieldClassName()`, and the registry's `FieldGroupRoot` with it, hides a field where its `grid` sets `hidden`.

Migration:

- With cascade layers of your own, add `schema-engine` to your `@layer` order statement, as above. Without it, the layer is created when the sheet arrives, after the layers you declared before, and the theme's rules beat those layers.
- `--se-item-display-mode` is gone: give the item its `display` with a class.
- `getGridItemVariables` no longer writes `--se-item-display` and its per-breakpoint variants. A host that wrote its own classes beside them takes the item's classes from `gridElement(theme, 'item', { grid })`. A React widget that builds its own host on `containerStyles` adds `useFieldClassName()` to the host's classes, as `FieldGroupRoot` does.
- Rules of yours that lost to the sheet before now apply. A class that sets `display`, `grid-column`, `margin` or `justify-self` on an item (yours, or one a component library gives it) overrides what the item's `grid` config sets, so check the classes your fields and buttons carry. A UA margin is still reset by the item's zero block margins.
