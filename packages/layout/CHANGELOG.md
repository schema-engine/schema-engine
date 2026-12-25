# @schema-engine/layout

## 0.12.1

### Patch Changes

- Updated dependencies []:
    - @schema-engine/registry@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies []:
    - @schema-engine/registry@0.12.0

## 0.11.0

### Minor Changes

- `GRID_CONTENTS_CLASS` (`se-grid-contents`) marks a host that has no box: the grid places the host's children as its own, and `findSubgridChainBreaks` does not report the host. It replaces `placementOnly` on `gridElement`, which is deprecated. ([#779](https://github.com/schema-engine/schema-engine/pull/779))

### Patch Changes

- Updated dependencies [[`93d89e3`](https://github.com/schema-engine/schema-engine/commit/93d89e311e284a2c1c69929f63ad9890f867823c)]:
    - @schema-engine/registry@0.11.0

## 0.10.0

### Minor Changes

- `gridElement` takes `placementOnly` for an `item`, which leaves out the block margins of its `grid`: for a box around an element whose own host takes the same `grid`. ([#729](https://github.com/schema-engine/schema-engine/pull/729))
- Peer range change: the `zod` peer of these packages is now `^4.6.6` (was `^4.5.0`). Update zod to 4.6.6 or later: 4.6.5 and earlier let a large array submitted to an array schema exhaust memory (GHSA-mrhx-c7xc-m3w5), and 4.6 also fixes the JSON Schema output of chained checks. Check: `npm ls zod` (or `pnpm why zod`) lists no version below 4.6.6. ([#756](https://github.com/schema-engine/schema-engine/pull/756))

### Patch Changes

- The registry README, the registry and layout agent skills and the `resolve` option documented in the registry's types no longer read zod's `core` or `locales` namespace as a value: they import `$ZodType` from `zod/v4/core`, so an app that copies them does not bundle every zod locale. ([#695](https://github.com/schema-engine/schema-engine/pull/695))
- Updated dependencies [[`a4fa07f`](https://github.com/schema-engine/schema-engine/commit/a4fa07fbe64155a33d526d0e6038c16e2c9ad29e), [`b6cd20d`](https://github.com/schema-engine/schema-engine/commit/b6cd20d6359d84d0d03a8b92a7d2247fa93da201), [`76160ac`](https://github.com/schema-engine/schema-engine/commit/76160ac80e7282bd373e21225f9e44cb420d9211)]:
    - @schema-engine/registry@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies []:
    - @schema-engine/registry@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [[`0fd4073`](https://github.com/schema-engine/schema-engine/commit/0fd40739d98dab477e98e27deda09e7eba906c87), [`33e8721`](https://github.com/schema-engine/schema-engine/commit/33e8721abf43bbbd0080509236801a7732355b5b), [`7f6b72e`](https://github.com/schema-engine/schema-engine/commit/7f6b72e978ef344049086f203b80c982c764cc5f)]:
    - @schema-engine/registry@0.9.0

## 0.8.1

### Patch Changes

- The packages no longer ship `CHANGELOG.md`; each README links the changelog on GitHub. ([#636](https://github.com/schema-engine/schema-engine/pull/636))
- Updated dependencies [[`2b291b4`](https://github.com/schema-engine/schema-engine/commit/2b291b40aaa2874b84dabcf643bb16b28fde13c2)]:
    - @schema-engine/registry@0.8.1

## 0.8.0

### Breaking changes

- The theme sheet sits in the `schema-engine` cascade layer; list it in your layer order ([#568](https://github.com/schema-engine/schema-engine/pull/568)).
- A number in `grid.column` or `grid.row` is a CSS grid line ([#549](https://github.com/schema-engine/schema-engine/pull/549)).

## 0.7.0

### Minor Changes

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333) Thanks [@andeeplus](https://github.com/andeeplus)! - The Schema Engine packages that an app shares between packages are now peer dependencies, so an install holds one copy of each. A second copy of `@schema-engine/registry` would have its own `RegistryError`, so `instanceof RegistryError` failed for an error thrown from the other copy; the layout theme brand already guarded against duplicates for the same reason.

    - `@schema-engine/registry` is a peer dependency of `@schema-engine/layout`, `@schema-engine/actions`, `@schema-engine/forms` and `@schema-engine/forms-radiant`.
    - `@schema-engine/layout` and `@schema-engine/actions` are peer dependencies of `@schema-engine/forms`.
    - None of them is a regular dependency any more. Install the packages you use next to the ones they share:

    ```sh
    # Before: pnpm add @schema-engine/forms zod
    pnpm add @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry zod

    # Before: pnpm add @schema-engine/layout zod
    pnpm add @schema-engine/layout @schema-engine/registry zod

    # Before: pnpm add @schema-engine/actions zod
    pnpm add @schema-engine/actions @schema-engine/registry zod
    ```

    A renderer takes the same set as `@schema-engine/forms` plus itself: `pnpm add @schema-engine/forms-react @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry react react-dom zod`, and for Radiant `@schema-engine/forms-radiant` with its `@ecopages` packages. `RegistryError` carries no brand: a package manager reports a missing or mismatched peer, which is the install to fix.

### Patch Changes

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`05edcc4`](https://github.com/schema-engine/schema-engine/commit/05edcc4b244995b3898c7f938051b71813baabbe) Thanks [@andeeplus](https://github.com/andeeplus)! - `areaClaimIssues(grid, items, options?)` is exported: the check that every item's `area` is drawn by the grid's template at each breakpoint and that every drawn area is claimed, which forms ran privately. It returns `LayoutIssue`s with a message clause the domain prefixes, as `gridSpanIssues` does; `options.itemNoun` and `options.unclaimedNote` let the domain word the unclaimed-area message. An item hidden at a breakpoint is not checked there, and the unclaimed-area check ignores `hidden`.

    ```ts
    import { areaClaimIssues } from '@schema-engine/layout';

    // Before: copy the check from forms (gridAreaTemplates, cascadeValues, elementAreaSlots, elementHiddenSlots, areaNames).
    // After:
    const issues = areaClaimIssues(grid, items, { itemNoun: 'field' });
    ```

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`fbcfc8b`](https://github.com/schema-engine/schema-engine/commit/fbcfc8b6483fca44bb55ffa54d6b37e2291ce2f4) Thanks [@andeeplus](https://github.com/andeeplus)! - The layout docs and skill correct the custom property table and say which `--se-*` properties are the stable contract. Items clamp a `span` to `--se-grid-track-count`, which the stylesheet declares on every grid, and not to `--se-grid-tracks`, which the renderer writes; the table now says so, and a docs test checks that every property in it is one the helpers write. The docs also say that breakpoint names are positions in container mode, and add guidance on choosing between a subgrid and container-derived tracks: a parent that draws `areas` rejects a subgrid, containment breaks a subgrid chain, grids in wrappers of equal width already share tracks, and a wrapper's padding shifts the width a breakpoint measures.

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`8e481da`](https://github.com/schema-engine/schema-engine/commit/8e481daa3899d8641d20a24db52a1cb73f4b7cc7) Thanks [@andeeplus](https://github.com/andeeplus)! - Layout gives every renderer one helper for the attributes and styles of an element on a grid. `gridElement(theme, role, config)` returns `{ className, attributes, style, styleText }` for a `container` (the wrapper a `query: 'container'` theme measures), a `grid`, an `item`, or an `item-container` (an item that is also the container its own grid is measured against), and `cssVariablesToText` writes custom properties as the text of a `style` attribute. `elements` of `getGridVariables` is optional, since only named widths need it. Both forms renderers write their step grids, child grids, grid containers and field hosts through it, and the per-renderer copies are gone. forms-react adds `useLayoutTheme()`, the theme of the engine in context.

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

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`fbcba64`](https://github.com/schema-engine/schema-engine/commit/fbcba647d7b1dae923887b2da7eceb8faf1cd1b3) Thanks [@andeeplus](https://github.com/andeeplus)! - A theme derives its breakpoints and track counts from one `grid.tracks` declaration, and a grid follows it with `columns: 'tracks'`, so spans clamp to the tracks a width really has. `tracks` is `{ min, gap, counts }`: each breakpoint starts at `n * min + (n - 1) * gap` for its count `n`, and a grid has one track below `sm`. In media mode the derived widths hold when the root font size is the browser default, since a media query resolves `rem` and `em` against the browser's initial font size and not the `html` font size; a page that changes the root font size uses `query: 'container'`. `tracks` and `breakpoints` cannot be combined (a type error, and a throw), `min` and `gap` share one unit (px, rem or em, since the widths are never converted), `min` is longer than zero and a count never falls below the one before (each of these throws), `gap` is a static length (the largest gap the grid renders), and a grid that sets a number or `'auto'` keeps that meaning.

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

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`e68652a`](https://github.com/schema-engine/schema-engine/commit/e68652aa22c56721d0c348fada478c0b84ca782d) Thanks [@andeeplus](https://github.com/andeeplus)! - `perBreakpoint(schema)` is exported: it builds the strict `{ default, sm, md, lg, xl, '2xl' }` object of optional entries that layout's own `responsive` keys use, so a schema that restricts what an item may set per breakpoint no longer copies the breakpoint names. It takes a classic `zod` schema as well as a Zod Mini one.

    ```ts
    import * as z from 'zod';
    import { perBreakpoint } from '@schema-engine/layout';

    const Entry = z.object({ columns: z.number() });

    // Before: the schema wrote { default, sm, md, lg, xl, '2xl' } by hand and drifted if the names changed.
    // After:
    const Responsive = z.optional(perBreakpoint(Entry));
    ```

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`a69b1b6`](https://github.com/schema-engine/schema-engine/commit/a69b1b6990eb89d3e46905a62f2b4672815d9ea9) Thanks [@andeeplus](https://github.com/andeeplus)! - `grid.span` accepts `'all'`, which spans every track of the grid in every `columns` mode, `'auto'` included, and passes the span checks. It replaces a raw `column: '1 / -1'` for a full-width row on a numeric grid.

    ```ts
    // Before: not clamped, and skips gridSpanIssues.
    const row = { grid: { column: '1 / -1' } };
    // After:
    const full = { grid: { span: 'all' } };
    ```

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`534951b`](https://github.com/schema-engine/schema-engine/commit/534951b512d2f1a14f324e6f7949698cdc1e7752) Thanks [@andeeplus](https://github.com/andeeplus)! - `createLayoutTheme` takes `tokens`: token values set on axis values of the theme, keyed by axis and then value, and compiled into the theme's own scoped stylesheet after the axis tokens. A theme retunes a token of an axis without redefining the axis and without writing a selector keyed on the theme id by hand. An axis or value the theme does not have is a type error and throws. A property that is not a token of the overridden value itself is a type error and throws (a CSS hook such as `--se-space-compact`, or a token only another value of the axis declares, would reach a theme nested inside through inheritance; a value that should isolate a token declares it). The types read the token names `defineAxis` now keeps for each value (`AxisRegistration` takes them as an optional third type parameter, so code that names it with two still compiles), with the `appearance` list written inline or `as const`; the throws also check untyped data. The tokens are part of the theme id, and a theme without them keeps the id it had.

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

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`180d992`](https://github.com/schema-engine/schema-engine/commit/180d992e19f56c0afa6cc7addf2fd27982ce84fb) Thanks [@andeeplus](https://github.com/andeeplus)! - `validateForm` reports a form or step grid that sets `columns: 'tracks'` under a layout theme that declares no `grid.tracks`, at the `columns` key that sets it, where that value is in effect (a top-level `'tracks'` that `responsive.default` overrides is not reported) (`Form grid sets columns 'tracks' but the theme declares no grid.tracks ...`). A document is data, so the mistake is reported by validation and does not crash rendering. Layout exports `gridTracksIssues(grid, theme.grid)` for other domains, returning `LayoutIssue`s like `gridSpanIssues`.

- [#478](https://github.com/schema-engine/schema-engine/pull/478) [`fd5d32d`](https://github.com/schema-engine/schema-engine/commit/fd5d32d7b539b815644148027f7c18e1e75e0012) Thanks [@andeeplus](https://github.com/andeeplus)! - `createAppearanceSchema` takes a `LayoutTheme` and types its output as the theme's pick, so a parsed document's `appearance` needs no cast or hand-written copy of the axes.

    ```ts
    import { createAppearanceSchema, createLayoutTheme, type BuiltInAppearanceAxes } from '@schema-engine/layout';

    const theme = createLayoutTheme();

    // Before: the schema was built from `theme.appearance` and parsed to `{ [x: string]: 'compact' | ... | undefined }`.
    // After: pass the theme; the output is `AppearanceInput<BuiltInAppearanceAxes>`.
    const Appearance = createAppearanceSchema(theme);
    ```

    Passing the axis registry (`theme.appearance`) still returns the strict object schema it did, typed by axis name only, so `z.extend` and `.shape` keep working on it.

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e) Thanks [@andeeplus](https://github.com/andeeplus)! - Document how Zod schemas export through `exportTreeSchema`. Classic `zod` carries `~standard.jsonSchema`, `zod/mini` does not, and a classic schema that embeds a mini one (every schema of `@schema-engine/layout` is one) throws in that converter, which Zod keeps partial so an app bundles only the flavour it uses. `z.toJSONSchema` is Zod's complete converter, so the way to export Zod schemas is `resolve: (schema, { io, target }) => (schema instanceof z.core.$ZodType ? z.toJSONSchema(schema, { io, target }) : undefined)`. Zod writes a union of primitives as a `type` list, which strict Ajv refuses unless it is created with `allowUnionTypes: true`. The `hint` of a registry reaches only an unregistered `$type` in a slot without `accepts`, or an accepted `$type` nobody registered.
- Updated dependencies [[`15c9959`](https://github.com/schema-engine/schema-engine/commit/15c9959004cabae87d258d51373b27ccc3ef949b), [`b150e0a`](https://github.com/schema-engine/schema-engine/commit/b150e0ae706144a37ebac89d793c18b55d4457fa), [`17b345b`](https://github.com/schema-engine/schema-engine/commit/17b345b559964b684f6404b5fb462abd38e7be0e), [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e), [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333)]:
    - @schema-engine/registry@0.7.0

## 0.6.0

### Minor Changes

- [#446](https://github.com/schema-engine/schema-engine/pull/446) [`bacef31`](https://github.com/schema-engine/schema-engine/commit/bacef3173f05807b5fed658655d401558450d04c) Thanks [@andeeplus](https://github.com/andeeplus)! - Layout adds to its API and raises its `zod` floor to `^4.5.0`. Nothing else in it breaks.

    - `createRecipeRegistry(protocol, recipes, options?)` takes the registry options of `@schema-engine/registry` as a third argument, such as `{ hint }`, the sentence that ends the message of an unregistered recipe `$type`.
    - Recipe protocol violations, slot defaults that their slot schema rejects, slot defaults or appearance axes on a slot the recipe does not declare, and slot declarations that disagree with the recipe's slot schemas throw `RegistryError` with the code `'invalid-declaration'`, where 0.5 threw a plain `Error`. A slot schema that does not implement Standard Schema throws `'invalid-schema'`. The error identifies the recipe by `kind: 'Recipe'` and its `$type`, and its message is unchanged.
    - New entry `@schema-engine/layout/testing` exports `findSubgridChainBreaks(root)`, a DOM check for a renderer's tests that returns one sentence per break in a subgrid's chain to its grid (a box without `GRID_SUBGRID_CLASS`, a subgrid without `data-se-theme`, a subgrid with no grid above it), so a wrapper that silently drops the subgrid's tracks fails `expect(findSubgridChainBreaks(container)).toEqual([])`. The main entry keeps no DOM types.

- [#447](https://github.com/schema-engine/schema-engine/pull/447) [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892) Thanks [@andeeplus](https://github.com/andeeplus)! - **Zod `^4.5.0` is required.** The peer range of `zod` was `^4.0.17`, which promised more than the packages work with: Zod before 4.2.0 has no Standard JSON Schema target names and no `~standard.jsonSchema`, and the JSON Schema export of the forms engine needs Zod 4.5.0, where the catalog ids of a schema are written as `$defs` entries. Update `zod` to 4.5.0 or later.

    ```json
    // before
    { "peerDependencies": { "zod": "^4.0.17" } }
    // after
    { "peerDependencies": { "zod": "^4.5.0" } }
    ```

### Patch Changes

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

- Updated dependencies [[`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077), [`5addcce`](https://github.com/schema-engine/schema-engine/commit/5addcceecabfc0d94580435217ce13fc566a3410), [`612d332`](https://github.com/schema-engine/schema-engine/commit/612d33213af7d9a1d2a71ebf7ccddf8279c492c7), [`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26), [`7e86306`](https://github.com/schema-engine/schema-engine/commit/7e86306754c0e1689205c33cafba9fdc07d37aff), [`56381d9`](https://github.com/schema-engine/schema-engine/commit/56381d9d82a9b50a6ac5d9723354a82984de8609)]:
    - @schema-engine/registry@0.6.0

## 0.5.2

### Patch Changes

- [#425](https://github.com/schema-engine/schema-engine/pull/425) [`61750ae`](https://github.com/schema-engine/schema-engine/commit/61750ae1c1739331d93590d4b745cff7847fdbcc) Thanks [@andeeplus](https://github.com/andeeplus)! - A layout theme can measure its breakpoints against the grid's own wrapper instead of the window: `createLayoutTheme({ grid: { query: 'container' } })`. The breakpoint tokens, gap ramps and cascade are the same, so a document is unchanged by it; the stylesheet emits `@container se-grid (min-width: ...)` where it emitted `@media`, and one rule for the new `GRID_CONTAINER_CLASS` (`se-grid-container`), a block with inline-size containment that must wrap each grid, nested grids included. `query` defaults to `'media'`, and a theme without it keeps the stylesheet and the id it had. The two modes are different themes: their ids differ. `NormalizedGridTheme` gains `query`, and `GridQueryMode` is exported. In container mode each grid and item resets its private breakpoint gates in its base rule, so a nested grid below a breakpoint keeps its own layout when the grid around it is above it.

- [#432](https://github.com/schema-engine/schema-engine/pull/432) [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f) Thanks [@andeeplus](https://github.com/andeeplus)! - An element can size itself in tracks with `grid: { span: n }` (`ElementGridConfig.span`, also in `responsive`), and a grid can pack its items with `autoFlow: 'row' | 'dense'` (`GridLayoutConfig.autoFlow`, top level only). A span compiles to `span min(n, var(--se-grid-track-count, 1))`, so it never passes the tracks the grid has and never makes an implicit column. The grid publishes its track count beside its template as `--se-grid-tracks[-slot]` (`columns: n` gives `n`, named widths 12, `areas` the row length, `columns: 'auto'` one), the stylesheet resolves it through the same gated cascade as the template, so the clamp changes at the width the tracks do in a media theme and in a container theme, and a subgrid inherits its parent's resolved count. `columns: 'auto'` cannot clamp a span in CSS (its track count is not computable), so a span there is one track; give the grid `columns` per breakpoint, with a container theme, instead. The stylesheet grows by about 620 bytes (80 gzipped) in every theme, one more row in the grid rule's property table plus `grid-auto-flow`; existing layouts render the same. New exports `spanPlacementIssue` (a span beside `width`, `offset`, `column` or `area` in one slot) and `gridSpanIssues` (a span under `columns: 'auto'`); a subgrid now also rejects `span`.

    `subgridPlacementIssue` now names `responsive.default` when the conflicting key is written there, instead of the top-level key.

    `columns` must now be a whole positive number or `auto`. A fractional, zero or negative count used to pass validation and produced an invalid `repeat()` in the stylesheet; it is now an issue at `columns`, since it is also the count a `span` is clamped to.

- [#434](https://github.com/schema-engine/schema-engine/pull/434) [`a2a2fc7`](https://github.com/schema-engine/schema-engine/commit/a2a2fc7360c46c2b25c78ed259173434a5ea8ccf) Thanks [@andeeplus](https://github.com/andeeplus)! - Docs and the shipped skill reference only. The README and the skill now say when to use an appearance axis (a look an author picks among 2 to 5) and when to use identity tokens (a value every entity has for itself, such as a colour per machine: the host's own `data-<domain>` attribute and CSS that sets the tokens), and the skill gains a tested card recipe that is not a form, with the split between what a recipe holds (shell, slot config) and what a document holds (slot content). No API changes.

- [#426](https://github.com/schema-engine/schema-engine/pull/426) [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375) Thanks [@andeeplus](https://github.com/andeeplus)! - An element can lay its children on its parent grid's column tracks and gap with `grid: { subgrid: true }` (`ElementGridConfig.subgrid`, top level only, never in `responsive`). It spans its parent's full row, so it takes no `width`, `offset`, `column`, `area`, `justifySelf` or `placeSelf`. The stylesheet gains three rules for the new `GRID_SUBGRID_CLASS` (`se-subgrid`) in both query modes, which add about 360 bytes to every theme, since a theme cannot know which documents will use them: a box becomes a column subgrid on the parent's gap, a child that is not an item spans the row, and an inner `se-grid` takes the parent's template, gap and default column. `getGridItemVariables` emits the full-row placement. New exports `GRID_SUBGRID_CLASS`, `elementIsSubgrid` and `subgridPlacementIssue`; a domain passes the children of its subgrids among the items it gives `getGridVariables`.

- [#429](https://github.com/schema-engine/schema-engine/pull/429) [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75) Thanks [@andeeplus](https://github.com/andeeplus)! - The slot schemas of a recipe spec can be any Standard Schema that validates synchronously: Zod Mini, Valibot or one you write with `standardSchema`. `defineProtocolRecipeSpec` and `defineRecipeSpec` build the view schema themselves, so a spec no longer needs `zod/mini`. A recipe registration carries the slot schemas as `slotSchemas`, and `createRecipeRegistry` (so `createFormEngine`) throws when they do not list exactly the recipe's `slots`, or one is not a Standard Schema. `bindRecipe`, `readSlotConfig`, `getSlotConfig`, `defineFormRecipe`, `defineRecipe` (React and Radiant), `useViewConfig` and `RadiantRecipePayload` take any Standard Schema instead of a Zod one. Specs with Zod Mini slot schemas need no change: the same call gives the same types for `view`, `slotDefaults` and `getSlotConfig`, and the same JSON Schema. In the JSON Schema export, a Zod slot is exported in full, a slot that provides Standard JSON Schema (`~standard.jsonSchema`) is exported as what it returns, and any other slot (Valibot, or a hand-written one without `jsonSchema`) is listed as an open object (`additionalProperties: {}`) with the `appearance` values the recipe declares for it. `@schema-engine/forms-react` and `@schema-engine/forms-radiant` now depend on `@standard-schema/spec` for these types.

    Breaking, and shipped as a patch while the packages have no users outside this repository:

    - `spec.schema` and `recipe.schema` are no longer Zod schemas, so `.parse`, `.safeParse`, `.shape` and passing them to `z.toJSONSchema`, `z.extend` or `z.safeExtend` fail. Validate with `safeParseStandardSchema(spec.schema, view)` from `@schema-engine/registry` (or `safeParseNode`), get a JSON Schema from the forms engine (`describeRecipe`, `generateJSONSchemaCollection`), and compose from `spec.slotSchemas`.
    - `RecipeViewSchema<TType, TSlots>` is now a `StandardSchemaV1<Input, Output>`, not a `ZodMiniObject`. Read its types with `StandardSchemaV1.InferInput` and `InferOutput`.
    - `appearanceAxes` on a slot whose schema input has no `appearance` key is a compile error, for every slot schema and not only strict Zod objects. A non-strict `z.object` slot without an `appearance` key used to pass, because it dropped the key instead of rejecting it; it now fails to compile. The runtime check that probed the schema for the key is gone, since Standard Schema reports no issue codes to probe with, and `resolveRecipeView` removes `appearance` before the slot schema parses. A spec cast past the types now fails only at compile time. Migration: add `appearance: z.optional(AppearanceConfigSchema)` (or the library's equivalent) to the slot schema, or use a loose object; a hand-written slot states its input type with `standardSchema<TOutput, TInput>`.
    - Messages changed. A key the recipe does not declare is an issue at that key (`Recipe 'x' does not accept view key 'y'. Allowed: ...`) and not an `unrecognized_keys` issue at the view. A bad `slotDefaults` entry reads `slotDefaults.<slot> is invalid: <path>: <message>`, with the message of the slot library and the offending key in the path (an unknown key a library reports on the object, as Zod does, is named at the key).

- Updated dependencies [[`67e2556`](https://github.com/schema-engine/schema-engine/commit/67e25562959cc0242a56a59ec8d982f6e21fc93b), [`bdff897`](https://github.com/schema-engine/schema-engine/commit/bdff897952056ea0a4033e014692f5afc78c96d0), [`40a3d6f`](https://github.com/schema-engine/schema-engine/commit/40a3d6f8f111ebcd00cad0e72d056d5aa3710488), [`a719ba4`](https://github.com/schema-engine/schema-engine/commit/a719ba4e773cd3223bb7e4e6723e82a1006d1874), [`e1813af`](https://github.com/schema-engine/schema-engine/commit/e1813af3efa2c20e93f3a790651dc29a5115d2d0), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75)]:
    - @schema-engine/registry@0.5.2

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.

- [#402](https://github.com/schema-engine/schema-engine/pull/402) [`31caacb`](https://github.com/schema-engine/schema-engine/commit/31caacb15911743031a4fd79ba5453a2003d9927) Thanks [@andeeplus](https://github.com/andeeplus)! - Keep an item's `--se-item-display-mode` to that item: each grid now resets it, so the fields inside a fieldset that lays itself out as a grid stay `block` instead of turning into grids.
- Updated dependencies [[`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39)]:
    - @schema-engine/registry@0.5.1
