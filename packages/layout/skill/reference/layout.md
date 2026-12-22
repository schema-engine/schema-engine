# @schema-engine/layout

Domain-neutral layout: the grid, the appearance axes and the theme that compiles both. It knows nothing about forms, so any container of items can use it; the forms engine takes a theme as `layout`. The terms are defined in the router (`SKILL.md`).

## One theme

`createLayoutTheme({ grid, appearance, tokens }, { reservedNames? })` compiles the grid vocabulary and the appearance axes once into a frozen theme: `id` (the value of `data-se-theme`), `css` (one stylesheet scoped by `[data-se-theme="<id>"]`), `grid`, `axes` (axis name to its values) and `appearance` (the axes as a read-only registry). Options that describe the same theme give the same id, so two engines built from equal options share a stylesheet; pass one compiled theme to several consumers to make them carry the same `data-se-theme`. `getDefaultLayoutTheme()` is the shared default and `isLayoutTheme(value)` tells a theme from options for one.

An engine takes either one as its `layout` (`LayoutInput`). `createLayoutTheme` refuses an axis named in `reservedNames`; a theme compiled elsewhere skips that check, so an engine runs `assertAxesNotReserved(theme, reservedNames)` on a theme it is given, which throws the same way. Every layout check returns `LayoutIssue`s, `{ message, path, code, params }`, with the path relative to the thing checked and a stable `layout/` code (`LayoutIssueCode`) whose `params` (`LayoutIssueParams`) hold the offending data, so a host words the issue without the English message.

```ts title="layout/theme.ts"
import {
	builtInAxes,
	createLayoutTheme,
	defineAxis,
	getAppearanceAttributes,
	gridElement,
	mergeAppearance,
} from '@schema-engine/layout';

const tone = defineAxis({
	$type: 'tone',
	metadata: { name: 'Tone' },
	default: 'neutral',
	values: { neutral: {}, brand: { '--se-accent': '#f60' } },
});

export const theme = createLayoutTheme({
	grid: { breakpoints: { md: '50rem' }, gap: { default: '1rem' } },
	appearance: [...builtInAxes, tone],
});

export const attributes = getAppearanceAttributes(mergeAppearance({ size: 'compact' }, { tone: 'brand' }));

export const container = gridElement(theme, 'grid', { grid: { columns: 2 } });
```

## Appearance axes

An axis is one independent dimension of appearance with 2 to 5 named values, each a set of semantic CSS tokens (`--` keys) that components read; components never read the value itself. `defineAxis({ $type, values, default, metadata })` builds one and throws on a bad name, a bad value count, a token that is not a custom property or a `default` that is not a value. `builtInAxes` is `size` (`compact`, `default`, `comfortable`) and `surface` (`flat`, `outlined`, `elevated`); axes are registrations, so a later axis of the same `$type` replaces the earlier one, and a list without `builtInAxes` has neither. An axis becomes a `data-se-<axis>` attribute, so a domain passes the attribute names it already writes as `reservedNames`.

`createLayoutTheme({ tokens: { size: { compact: { '--se-space': '0.375rem' } } } })` sets token values on axis values of the theme without redefining the axis: keyed by axis and then value (a name the theme lacks is a type error and throws), each token one the overridden value itself declares (a CSS hook such as `--se-space-compact`, or a token only another value declares, is a type error and throws, since a theme nested below would inherit it, while every theme with the axis sets the value's tokens on its own elements; a value that should isolate a token declares it), compiled into the theme's own scoped stylesheet after the axis tokens, and part of the theme id. The types read the token names `defineAxis` keeps for each value, with the `appearance` list inline or `as const` (a list in a plain variable allows any axis, value and token); the throws hold for untyped data. Write `theme.css` to a file at build time to serve one static stylesheet for many cards.

An axis is for a look an author picks among a few. A value that every entity of a domain has for itself (a colour per machine, per brand, per tenant) is domain data, so it is not an axis, and `defineAxis` refuses more than five values. Write the domain's own attribute from the data (`data-machine="sampler"`, never a `data-se-*` name, which the renderers own), and have the host stylesheet map each value to the semantic tokens that components already read (`[data-machine="sampler"] { --primary: #e4572e; }`), generated from the same data. An axis value may read such a token (`'--se-surface-background': 'color-mix(in srgb, var(--primary) 12%, transparent)'`), so the pick stays a choice among a few looks while the colour stays the entity's. Choose an axis when an author picks among 2 to 5 looks, and identity tokens when every entity has its own value.

The pure helpers: `checkAppearance(authored, options)` validates a pick, `mergeAppearance(inherited, own)` lays a child over its parent, `pickSupportedAppearance(picks, axes)` keeps what an owner supports and `getAppearanceAttributes(selection)` produces the `data-se-*` attributes. Walking a document to inherit picks belongs to each domain. `createAppearanceSchema(theme, supported?)` is the closed schema of a pick, for JSON Schema export, and its output type is `AppearanceInput` of the theme's axes (`BuiltInAppearanceAxes` for the built-in ones), so a parsed document's `appearance` needs no cast; it also takes the theme's axis registry, and then returns the strict object schema (`z.extend` and `.shape` work) typed by axis name only. `AppearanceConfigSchema` is the open one (axis name to value). `withAppearanceAxes(schema, axes, supported?)` sets the `appearance` key of an object schema to the closed schema, and `withSlotAppearanceAxes(schema, axes, slotAxes?)` does it for each slot of a recipe's view schema. Both are for the export only: parse with the original schema.

## Grid

A grid container takes `columns`, `gap`, `gapX`, `gapY`, `areas`, alignment and a `responsive` map by breakpoint; a container also takes `autoFlow` (`'row'` or `'dense'`, top level only); an item takes `width`, `offset`, `span`, `area`, `column`, `row` (a whole line number other than 0, or a CSS line value as text such as `'1 / 3'`), self-alignment and block margins, and a `responsive` map by breakpoint that can also set `hidden`. `getGridVariables(grid, theme.grid, items)` and `getGridItemVariables(item.grid)` return records of `--se-grid-*` and `--se-item-*` custom properties that fit a React `style` and a plain `style` object. A renderer puts `GRID_CLASS` on every container, `GRID_ITEM_CLASS` on every item and `data-se-theme="<id>"` on both; the stylesheet selects those hooks and the classes `gridElement` adds beside them (`se-grid-hide-<slot>`, `GRID_SUBGRID_CLASS`, `GRID_CONTAINER_CLASS`). A host a renderer wraps an element in takes `GRID_CONTENTS_CLASS` and `display: contents`, so its children are placed as the grid's own. `gridElement(theme, role, config)` writes all three for one element and is the one way to do it: `role` is `'container'` (the wrapper of a `query: 'container'` theme), `'grid'` (`{ grid?, elements? }`, or `{ subgrid: true }` for a grid on the parent's tracks), `'item'` (`{ grid? }`; `placementOnly`, which leaves out the block margins, is deprecated, since a host around an element takes `GRID_CONTENTS_CLASS` and needs no box; an item that sets `grid.subgrid` also gets `GRID_SUBGRID_CLASS`, and one hidden at a width a `se-grid-hide-<slot>` class) or `'item-container'` (an item that is also the container its own grid is measured against, with `GRID_ITEM_CLASS` and `GRID_CONTAINER_CLASS` on one element; the grid inside is another element). It returns `{ className, attributes, style, styleText }`: the neutral classes (add your own beside them), `{ 'data-se-theme': id }`, the custom properties as a record for a `style` prop, and the same as text for a `style` attribute (`cssVariablesToText(variables)` writes that text for any record and does not escape it for HTML). `elements` of `getGridVariables` is optional; only named widths need it.

The `--se-*` custom properties that are the stable contract are the ones `getGridVariables` and `getGridItemVariables` write (with their per-breakpoint variants), `--se-grid-track-count` (declared by the stylesheet on every grid from `--se-grid-tracks`, inherited by items and subgrids: read it, never write it), and the public gap tokens `--se-grid-gap-*`; every other custom property in `theme.css` is private. Items clamp a `span` to `--se-grid-track-count`, not to `--se-grid-tracks`. The stylesheet sets no `display` on an item: `hidden` is a class `gridElement` adds per hidden width (`se-grid-hide-md` and the like), which the stylesheet hides with `display: none !important` in that width range only, so `getGridItemVariables` writes nothing for it. A child of a grid that is not an item takes the grid's default column (the full row in a grid of named widths).

`theme.css` sits in one cascade layer, `schema-engine` (`createLayoutTheme({ layer })` names another; a dotted name such as `components.schema-engine` nests it), so a host rule that is unlayered or in a later layer beats every theme rule on the same element. The renderer injects the sheet after the host's stylesheets, so a host with layers of its own names it in its order statement, after its reset and before its components: `@layer theme, base, schema-engine, components, utilities;`. Name it in every `@layer` order statement the host ships, not only the main one: the templates or starters a generator writes and a stylesheet built on its own, such as an embed's, included. A statement that loads before yours, or is the only one on a page (an embed's), and leaves `schema-engine` out puts the layer after every layer it lists. That fails silently: nothing throws or warns, and the only sign is a theme rule (a grid's `display`, an item's `grid-column` or margin) beating the host's class.

Breakpoints measure the window by default (`@media`). `createLayoutTheme({ grid: { query: 'container' } })` makes the same breakpoints, gap ramps and cascade measure the grid's own wrapper (`@container se-grid`), for a grid in a card, sidebar or panel; the document does not change, only the theme. The wrapper is an element with `GRID_CONTAINER_CLASS` and `data-se-theme="<id>"` around each grid, nested grids included, because a grid and its items must query one box and an element cannot query its own size. The forms renderers add it only in container mode. A grid with no wrapper keeps its narrowest layout, except that it hides no item: every `hidden` range is a container query. The wrapper has inline-size containment: it collapses in a shrink-to-fit parent, contains `position: fixed` descendants, and an `em` breakpoint resolves against its font size. The two modes are different themes with different ids.

`grid: { subgrid: true }` on an item makes it span its parent's full row (`1 / -1`) and lay its own children on the parent's column tracks and gap, so nested fields line up with the fields around them. It is top level only, never in `responsive`, and the item may not set `width`, `offset`, `span`, `column`, `area`, `justifySelf` or `placeSelf` (`subgridPlacementIssue` reports the key). Put `GRID_SUBGRID_CLASS` and `data-se-theme` on the item, on every box between it and the inner grid, and on the inner `GRID_CLASS` grid, which gets no inline track variables and no `GRID_CONTAINER_CLASS` wrapper; a box that is not a subgrid, or that has `container-type`, silently makes the children one column. Keep a `<fieldset>` out of the chain, because Chromium does not make one a subgrid: use a `div` with `role="group"` and `aria-labelledby` its heading. In a renderer's DOM test, `findSubgridChainBreaks(root)` from `@schema-engine/layout/testing` (an entry apart from the main one, which has no DOM types) returns one sentence per break in the chain of each subgrid under `root`: a box between it and its grid without the class, a subgrid without `data-se-theme`, or a subgrid with no grid above it. The walk up is not bounded by `root`. `expect(findSubgridChainBreaks(container)).toEqual([])` fails with the offending `div.wrapper` named. Pass the children of every subgrid among the items you give `getGridVariables`, so the parent gets 12 tracks when they use `width`. The edge fields are inset by the item's border and padding; interior lines match exactly.

Subgrid or container-derived tracks: a parent that draws `areas` rejects a subgrid; a `GRID_CONTAINER_CLASS` wrapper (`container-type`) in the chain breaks it; in a container theme, grids in wrappers of equal width with the same `columns` and gap already have the same column lines, so they need no subgrid; and a wrapper's padding is outside the width its breakpoints measure (the content box), so pad an element inside it. In container mode the names `sm` to `2xl` are positions in the ladder, not device sizes.

`span: 'all'` is the whole row of the grid in every `columns` mode (`grid-column: 1 / -1`), `columns: 'auto'` included, so it is not clamped and `gridSpanIssues` has no issue with it. `span: n` (a positive integer, top level or per breakpoint) sizes an item in tracks and never past the grid's own: it compiles to `span min(n, var(--se-grid-track-count, 1))`. The grid publishes the count it draws as `--se-grid-tracks[-slot]` (`getGridVariables` writes it beside every template: `columns: n` gives `n`, named widths 12, `areas` the row length), the stylesheet resolves it through the same gated cascade as the template, so the clamp switches at the width the tracks do, in a media theme and in a container theme, and a subgrid inherits the resolved count of its parent grid. An item and the grid it contains must be different elements. `columns: 'tracks'` takes the count the theme's `grid.tracks` declares at each breakpoint, one track below the first (`createLayoutTheme({ grid: { tracks: { min: '6rem', gap: '0.5rem', counts: { sm: 5, md: 7, lg: 9, xl: 11, '2xl': 13 } } } })` derives each breakpoint as `n * min + (n - 1) * gap` (in media mode those widths hold at the browser's default root font size, since a media query resolves `rem` and `em` against the browser's initial font size, not the `html` font size; a page that changes the root font size uses `query: 'container'`, where `rem` resolves against the root font size; write tracks in `rem`, since an `em` track resolves against the grid's own font size and the widths hold only while that is the font size the query resolves against); `gap` is a static length, the largest gap the grid renders; `min` and `gap` share one unit (px, rem or em, a zero gap too), `min` is longer than zero and a count never falls below the one before, or the theme throws; `tracks` and `breakpoints` cannot be combined, in the type or at runtime; under a theme without them `columns: 'tracks'` stays at one track, which `gridTracksIssues` reports), so a span clamps there. `columns: 'auto'` has no countable tracks in CSS: a span there is one track, and `gridSpanIssues(grid, elements)` reports it (the path starts with the element's index) so a domain rejects it; give the grid `columns` per breakpoint instead, with a container theme. `spanPlacementIssue(element)` reports a `span` (a number or `'all'`) that shares a slot with `width`, `offset`, `column` or `area`. `autoFlow: 'dense'` backfills earlier gaps with later, smaller items; it changes visual order, not DOM or focus order. There is no `width: 'auto'`: content sizing is `columns: 'auto'` with `minColumnWidth`.

The grid keys are Zod Mini schemas, each with the type inferred from it: `GridLayoutConfigSchema` for a container's `grid`, `GridBreakpointConfigSchema` for one breakpoint of it, `ElementGridConfigSchema` for an item's `grid` and `ItemGridBreakpointSchema` for one breakpoint of that. `perBreakpoint(schema)` builds the strict `{ default, sm, md, lg, xl, '2xl' }` object of optional entries that `responsive` is, for a schema that restricts what an item may set per breakpoint (`responsive: z.optional(perBreakpoint(Entry))`); it takes a classic `zod` schema as well as a Zod Mini one, so no consumer copies the breakpoint names. The names are exported as lists: `GridGapTokens` (`none`, `compact`, `default`, `loose`, `wide`), `GridWidthNames` (`full`, `three-quarters`, `two-thirds`, `half`, `third`, `quarter`) and `GridOffsetNames` (the widths without `full`). A named width or offset is a share of `WIDTH_TRACKS` (12) tracks, and the keys in `GRID_TEMPLATE_KEYS` (`columns`, `minColumnWidth`) define a template, so they cannot meet named widths. Because they are `zod/mini` schemas, a classic `zod` registration schema that embeds one has no working `~standard.jsonSchema` (Zod's converter throws), so `exportTreeSchema` of `@schema-engine/registry` needs `resolve: (schema, { io, target }) => (schema instanceof $ZodType ? z.toJSONSchema(schema, { io, target }) : undefined)` for it (`$ZodType` is from `zod/v4/core`): `z.toJSONSchema` is Zod's complete converter, and `instanceof` narrows the Standard Schema `resolve` receives.

A domain that validates elements reads their grid with pure checks that take an element or a grid as `unknown`, so they run before any schema has parsed it.

- `elementGridKeys(element)` is the set of `grid` keys an element sets, at the top level or in any breakpoint. `elementUsesGridWidths(element)` is whether it sets `width` or `offset`, and `elementIsSubgrid(element)` whether it sets `subgrid: true`.
- `namedPlacementOverflow(element)` is the first slot where `offset` and `width` together pass the 12 tracks, `{ slot, tracks }`, or `undefined`. Two slots that each look valid can overflow together, because each carries the other's value up the cascade.
- `gridAreaTemplates(grid)` is the `areas` templates by slot, each a list of rows of cells, `gridUsesAreas(grid)` is whether there are any, `areaNames(rows)` the names a template uses and `areaTemplateIssues(grid)` the reasons CSS would drop one: rows of unequal length, or an area that is not a rectangle. `areaClaimIssues(grid, items, { itemNoun?, unclaimedNote? })` reports an item whose area the template does not draw at a breakpoint (an item hidden there is not checked) and an area no item claims (a hidden item still claims), the claim issues first, each with a path that starts with the item's index and the unclaimed ones relative to the grid (`['areas']` or `['areas', slot]`); it assumes `areaTemplateIssues` found nothing, and the domain prefixes each message and names its item (`itemNoun: 'field'`). `elementAreaSlots(element)` is the area an element sets at each slot and `elementHiddenSlots(element)` the `hidden` it sets at each.
- `gridTracksIssues(grid, theme.grid)` reports a grid that sets `columns: 'tracks'` under a theme that declares no `grid.tracks`, at the `columns` key that sets it (`['columns']`, `['responsive', 'default', 'columns']` or `['responsive', 'md', 'columns']`), and only the first breakpoint where it is in effect. Within a breakpoint the last `columns` wins, as in emission, so a top-level `'tracks'` that `responsive.default` overrides is not reported. `getGridVariables` does not throw there: the grid stays at one track.
- `cascadeValues(authored)` resolves a value set at some slots (`default` or a breakpoint name) to what every slot gets: its own value, else the last one a narrower slot set, the fallback the stylesheet emits.

## Recipe protocol

A recipe composes named slots into a view. `defineRecipeProtocol({ slots, kinds, rules? })` declares a domain's slots (in composition order) and kinds once. Each rule is `{ name, check(recipe) }`: `check` reads the recipe's `$type`, `kind` and `slots` and returns a phrase that says what is wrong, or `undefined` when the recipe passes. `assertRecipeRules(protocol, recipe)` throws for a kind or slot the protocol does not declare and for a rule that fails (`Recipe 'x' breaks rule 'name': <phrase>.`); `defineProtocolRecipeSpec` and `createRecipeRegistry` run it, so a hand-written recipe is checked too. `defineProtocolRecipeSpec` also throws `RegistryError` (`'invalid-declaration'`) for a `slotDefaults` entry its slot schema rejects and for `slotDefaults` or `appearanceAxes` on a slot the recipe does not declare. `defineProtocolRecipeSpec`, `bindRecipe` and `createRecipeRegistry` build the recipes of that protocol. Forms is the first protocol, and nothing in the contract is form-specific. A spec's `slotSchemas` take any Standard Schema that validates synchronously (Zod Mini, Valibot or one you write), and `spec.schema` is a Standard Schema, not a Zod one: validate it with `safeParseStandardSchema` (`@schema-engine/registry`). A slot that declares `appearanceAxes` must take an `appearance` key in its schema input, which the types check. `bindRecipe` keeps the slot schemas on the registration as `slotSchemas`, which `createRecipeRegistry` checks against the recipe's `slots`.

## Recipes outside forms

The recipe holds the shell and the config of each slot: the slot schemas, `slotDefaults` and `appearanceAxes`, plus a render payload that `bindRecipe` attaches (a React component for one renderer, a Radiant one for another; the package never reads it). The document holds which recipe it takes, as a `view` (the recipe's `$type` and the config of its slots), and the content of the slots, which is plain data the recipe does not read. `resolveRecipeView(recipe, view, { axes, inherited })` lays the recipe's defaults under the view, resolves each slot's appearance and parses the result, returning `{ issues, view }` or `{ issues, schemaIssues }`; `readSlotConfig(view, slot, schema)` reads one slot of a resolved view, typed by `schema` without parsing again. `mergeSlotDefaults(view, slotDefaults)` is the first step on its own: a view's slots laid over the defaults, deep for plain objects, while an array or other value replaces the default whole. `RecipeViewModel` (`kind` and the resolved `viewConfig`) is what every recipe renderer receives, and a domain extends it. The same spec bound twice, once for each renderer, draws the same document in both.

```ts title="layout/card-recipe.ts"
import * as v from 'valibot';
import {
	bindRecipe,
	createRecipeRegistry,
	defineProtocolRecipeSpec,
	defineRecipeProtocol,
	getDefaultLayoutTheme,
	readSlotConfig,
	resolveRecipeView,
} from '@schema-engine/layout';

export const cardProtocol = defineRecipeProtocol({
	slots: ['shell', 'header', 'body', 'footer'],
	kinds: ['card'],
});

export const cardSpec = defineProtocolRecipeSpec(cardProtocol, {
	$type: 'card',
	kind: 'card',
	metadata: { name: 'Card' },
	slotSchemas: {
		shell: v.strictObject({ appearance: v.optional(v.record(v.string(), v.string())) }),
		header: v.strictObject({ level: v.optional(v.picklist([1, 2, 3, 4, 5, 6]), 2) }),
		body: v.strictObject({ gap: v.optional(v.picklist(['sm', 'md']), 'md') }),
		footer: v.strictObject({ align: v.optional(v.picklist(['start', 'end']), 'start') }),
	},
	slotDefaults: { header: { level: 3 } },
	appearanceAxes: { shell: ['size', 'surface'] },
});

export const recipes = createRecipeRegistry(cardProtocol, [bindRecipe(cardSpec, { tag: 'article' })]);

const recipe = recipes.get('card')!;
const scope = { axes: getDefaultLayoutTheme().axes, inherited: {} };

export const resolved = resolveRecipeView(
	recipe,
	{ $type: 'card', shell: { appearance: { surface: 'outlined' } }, footer: { align: 'end' } },
	scope,
);

export const undeclared = resolveRecipeView(recipe, { $type: 'card', aside: {} }, scope);

export const footer = resolved.view && readSlotConfig(resolved.view, 'footer', cardSpec.slotSchemas.footer);
```
