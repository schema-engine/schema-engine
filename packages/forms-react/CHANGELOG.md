# @schema-engine/forms-react

## 0.8.0

### Minor Changes

- [#549](https://github.com/schema-engine/schema-engine/pull/549) [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245) Thanks [@andeeplus](https://github.com/andeeplus)! - - The shadcn registry's `FormSubmissionAlert` keeps a success alert until the next submission when `autoDismiss` is unset, as Forms Radiant does. Before, it hid after 5000 ms by default. Set `autoDismiss` (milliseconds) to hide it.
    - The registry's `date` element derives its `date` rule through `derivedRules`, as the built-in elements do, instead of a transform on its schema's `rules`. `DateFieldSchema` is a plain object schema, so `generateFormConfigSchema({ io: 'output' })` no longer throws for an engine that registers it, and `DateFieldConfig` is its inferred type.

### Patch Changes

- [#516](https://github.com/schema-engine/schema-engine/pull/516) [`0f33b3f`](https://github.com/schema-engine/schema-engine/commit/0f33b3f792b71c06ccbd394edd74522ac35387d1) Thanks [@andeeplus](https://github.com/andeeplus)! - Name the built-in action buttons by their visible text. The submit, next and previous buttons of the `actions` slot set an `aria-label`, so a screen reader heard "Submit form" while the button showed "Submitting...", and an author's `aria-label` that did not contain the visible text broke voice control ("click Send" found nothing; WCAG 2.5.3, label in name). Forms Radiant and the shadcn registry's `form-actions` and `wizard-actions` blocks now set no `aria-label` on these buttons, so their accessible name is the label you see, the submitting label included.

    Breaking: `WizardActionsConfigSchema` drops the `previousAriaLabel`, `nextAriaLabel` and `submitAriaLabel` labels, and `FormActionsConfigSchema` drops `submitAriaLabel`. The schemas are strict, so a form that still sets them fails validation. Put the text you want read in the visible label instead. The progress region's `regionAriaLabel` stays, since no visible text names that region.

    Before:

    ```ts
    view: {
    	$type: 'card-wizard',
    	actions: { labels: { next: 'Next', nextAriaLabel: 'Go to next step', submit: 'Send', submitAriaLabel: 'Send application' } },
    }
    ```

    After:

    ```ts
    view: {
    	$type: 'card-wizard',
    	actions: { labels: { next: 'Next', submit: 'Send application' } },
    }
    ```

    A recipe block you wrote or copied (a registry block, or one from the docs examples) that reads `labels.submitAriaLabel`, `labels.nextAriaLabel` or `labels.previousAriaLabel` no longer type-checks: delete those `aria-label` attributes, or run `shadcn add` again for the recipes item you installed (such as `schema-engine-form-recipes`).

- Updated dependencies [[`0f33b3f`](https://github.com/schema-engine/schema-engine/commit/0f33b3f792b71c06ccbd394edd74522ac35387d1), [`cba9997`](https://github.com/schema-engine/schema-engine/commit/cba9997df77aade300d8d5d55ad921c1c27302d4), [`4d37a60`](https://github.com/schema-engine/schema-engine/commit/4d37a60eea7ca3a596260a92aa0f077c11dc70dc), [`93750c8`](https://github.com/schema-engine/schema-engine/commit/93750c8c28e611c817e9258f82766b287be5a34b), [`539423d`](https://github.com/schema-engine/schema-engine/commit/539423d374dd511653d48e503064d43171d47ef2), [`5a41371`](https://github.com/schema-engine/schema-engine/commit/5a4137158c0ae0a88703f8b45ad41f63ab26edea), [`e5f0604`](https://github.com/schema-engine/schema-engine/commit/e5f060409e25b98825d954d4fae2f2d4f9f9d55b), [`60f7941`](https://github.com/schema-engine/schema-engine/commit/60f7941a85a4d78b8f2c99e82b736140e0b28b82), [`5ba3cb9`](https://github.com/schema-engine/schema-engine/commit/5ba3cb90807951d49918647c3c41f7fb5fc05a22), [`e9da839`](https://github.com/schema-engine/schema-engine/commit/e9da83981d600bcb831b37cdb399d9502cb984a0), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`70aaa7e`](https://github.com/schema-engine/schema-engine/commit/70aaa7e19b14c1fe0b2e306562f430b910abc01d), [`a8ea338`](https://github.com/schema-engine/schema-engine/commit/a8ea338904a5e6d8914c645eb1542b989caa91e0), [`ac74199`](https://github.com/schema-engine/schema-engine/commit/ac7419951f1b0ece0d0317083a8828cc07c9cbb3), [`4e98530`](https://github.com/schema-engine/schema-engine/commit/4e98530647551db5728b507e740a277ed8e354a9), [`59acf52`](https://github.com/schema-engine/schema-engine/commit/59acf5242217eabba089918b91b6b6316e17a85c), [`5c1893d`](https://github.com/schema-engine/schema-engine/commit/5c1893d98a0f0a68802909fb3debd77f37137b9f), [`f4ecb29`](https://github.com/schema-engine/schema-engine/commit/f4ecb290eab7e2f3539a1f53b968513556b51457), [`5c060ce`](https://github.com/schema-engine/schema-engine/commit/5c060ce3be377fe7d58264e548782e61afc8dfb2), [`855fcb1`](https://github.com/schema-engine/schema-engine/commit/855fcb160d08d24870da11352f0a4b1086046cd7), [`9316fa7`](https://github.com/schema-engine/schema-engine/commit/9316fa7d88a1f6a3b2135eed5c83053f5aa9a810), [`87087fc`](https://github.com/schema-engine/schema-engine/commit/87087fc0f66518e44becee4ad719cb04e3a8d245)]:
    - @schema-engine/forms@0.8.0
    - @schema-engine/layout@0.8.0

## 0.7.0

### Minor Changes

- [#483](https://github.com/schema-engine/schema-engine/pull/483) [`dc0a4a0`](https://github.com/schema-engine/schema-engine/commit/dc0a4a0f484a88e2a622e649cc0f7de0b4aca30d) Thanks [@andeeplus](https://github.com/andeeplus)! - Remove `useLayoutThemeId()`. The id of the layout theme is `useLayoutTheme().id`, so the package had two ways to read one value.

    Before:

    ```ts
    const themeId = useLayoutThemeId();
    ```

    After:

    ```ts
    const themeId = useLayoutTheme().id;
    ```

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

- Updated dependencies [[`31de0b0`](https://github.com/schema-engine/schema-engine/commit/31de0b0427f591a48a0ed417c68cf2b69b10fe89), [`8c96d69`](https://github.com/schema-engine/schema-engine/commit/8c96d691f973d89484f4f9e7ea08e207df367fa7), [`05edcc4`](https://github.com/schema-engine/schema-engine/commit/05edcc4b244995b3898c7f938051b71813baabbe), [`fbcfc8b`](https://github.com/schema-engine/schema-engine/commit/fbcfc8b6483fca44bb55ffa54d6b37e2291ce2f4), [`8e481da`](https://github.com/schema-engine/schema-engine/commit/8e481daa3899d8641d20a24db52a1cb73f4b7cc7), [`fbcba64`](https://github.com/schema-engine/schema-engine/commit/fbcba647d7b1dae923887b2da7eceb8faf1cd1b3), [`e68652a`](https://github.com/schema-engine/schema-engine/commit/e68652aa22c56721d0c348fada478c0b84ca782d), [`a69b1b6`](https://github.com/schema-engine/schema-engine/commit/a69b1b6990eb89d3e46905a62f2b4672815d9ea9), [`534951b`](https://github.com/schema-engine/schema-engine/commit/534951b512d2f1a14f324e6f7949698cdc1e7752), [`180d992`](https://github.com/schema-engine/schema-engine/commit/180d992e19f56c0afa6cc7addf2fd27982ce84fb), [`fd5d32d`](https://github.com/schema-engine/schema-engine/commit/fd5d32d7b539b815644148027f7c18e1e75e0012), [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e), [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333)]:
    - @schema-engine/forms@0.7.0
    - @schema-engine/layout@0.7.0

## 0.6.0

### Minor Changes

- [#456](https://github.com/schema-engine/schema-engine/pull/456) [`2aae56a`](https://github.com/schema-engine/schema-engine/commit/2aae56a0b700e6ce6b24b0e7b289f7ec42385dfb) Thanks [@andeeplus](https://github.com/andeeplus)! - The entries follow the renderer layout shared with forms-radiant: `.`, `/primitives`, `/debugger` and `/debugger.css` mean the same in both, and forms-react adds `/hooks`. Each export has one import path.

    - `FormDebugger` moves from `@schema-engine/forms-react/components/form-debugger` to `@schema-engine/forms-react/debugger`, and its styles from `@schema-engine/forms-react/global.css` to `@schema-engine/forms-react/debugger.css`. `global.css` held only the debugger's styles, so nothing else needs loading. The `style` field of the package is removed with it.
    - `ViewProvider` moves from `@schema-engine/forms-react/contexts`, which is removed, to `@schema-engine/forms-react/primitives`.
    - `FormEngineContext`, `FormEngineContextValue` and `createFormEngineContextValue` are no longer exported: read the engine with `useFormEngine` or `useOptionalFormEngine` from `@schema-engine/forms-react/hooks`.
    - `@schema-engine/forms-react/hooks` no longer re-exports what `@schema-engine/forms` declares, the names `@schema-engine/forms-react/contexts` re-exported come from `@schema-engine/forms/recipes`, and `SubmissionState` and `ViewContextValue`, which renamed two of those, are gone:

    | Before (from `@schema-engine/forms-react/hooks`)                                                                                   | After                                                      |
    | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
    | `FORM_ROOT`                                                                                                                        | `FORM_ROOT` from `@schema-engine/forms/state-container`    |
    | `FieldArrayValue`, `FormIssueFormatter`, `FormStateError`, `FormStateErrorsInput`, `FormStateIssue`, `FormSubmissionIssue` (types) | the same names from `@schema-engine/forms/state-container` |
    | `FormValues`, `FormSubmitHelpers`, `SubmissionStatus` (types)                                                                      | the same names from `@schema-engine/forms`                 |
    | `SubmissionState` (type)                                                                                                           | `FormSubmissionState` from `@schema-engine/forms`          |

    | Before (from `@schema-engine/forms-react/contexts`) | After                                              |
    | --------------------------------------------------- | -------------------------------------------------- |
    | `ViewContextValue` (type)                           | `ViewModel` from `@schema-engine/forms/recipes`    |
    | `ViewNavigation`, `ViewStep` (types)                | the same names from `@schema-engine/forms/recipes` |

    A copied shadcn `form-submission-alert.tsx` imports `FORM_ROOT` from `@schema-engine/forms/state-container`: run `shadcn add` for the item again, or change the import by hand.

    ```diff
    - import { FormDebugger } from '@schema-engine/forms-react/components/form-debugger';
    - import '@schema-engine/forms-react/global.css';
    + import { FormDebugger } from '@schema-engine/forms-react/debugger';
    + import '@schema-engine/forms-react/debugger.css';
    - import { ViewProvider } from '@schema-engine/forms-react/contexts';
    + import { ViewProvider } from '@schema-engine/forms-react/primitives';
    - import { FORM_ROOT, type FieldArrayValue, type SubmissionState } from '@schema-engine/forms-react/hooks';
    + import { FORM_ROOT, type FieldArrayValue } from '@schema-engine/forms/state-container';
    + import type { FormSubmissionState } from '@schema-engine/forms';
    ```

- [#447](https://github.com/schema-engine/schema-engine/pull/447) [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892) Thanks [@andeeplus](https://github.com/andeeplus)! - **Zod `^4.5.0` is required.** The peer range of `zod` was `^4.0.17`, which promised more than the packages work with: Zod before 4.2.0 has no Standard JSON Schema target names and no `~standard.jsonSchema`, and the JSON Schema export of the forms engine needs Zod 4.5.0, where the catalog ids of a schema are written as `$defs` entries. Update `zod` to 4.5.0 or later.

    ```json
    // before
    { "peerDependencies": { "zod": "^4.0.17" } }
    // after
    { "peerDependencies": { "zod": "^4.5.0" } }
    ```

### Patch Changes

- [#459](https://github.com/schema-engine/schema-engine/pull/459) [`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2) Thanks [@andeeplus](https://github.com/andeeplus)! - Diagnostics are plain tagged `console` messages, and `@ecopages/logger` is no longer a dependency. They no longer include submitted values, saved drafts, analytics event data, an action's returned data or a thrown value that is not an `Error`. The debug messages, which nothing could turn on, are removed.

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

- Updated dependencies [[`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2), [`1f80c6b`](https://github.com/schema-engine/schema-engine/commit/1f80c6b001fcdbf0b6b038e799bea6aceba62844), [`7d5319a`](https://github.com/schema-engine/schema-engine/commit/7d5319a367314501965b5813ec37b12ecb9cad11), [`b75f9bb`](https://github.com/schema-engine/schema-engine/commit/b75f9bb5b6e158a846773c394660450e00fa26ca), [`42aa01a`](https://github.com/schema-engine/schema-engine/commit/42aa01a3e0703b75144f871cbe3e0c113612ee6d), [`d19f372`](https://github.com/schema-engine/schema-engine/commit/d19f372888cbde7ea812583a2d51c9d78762ec85), [`bacef31`](https://github.com/schema-engine/schema-engine/commit/bacef3173f05807b5fed658655d401558450d04c), [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077), [`5714552`](https://github.com/schema-engine/schema-engine/commit/5714552399a90f1f31ec74df5cbb30c2e83a0892)]:
    - @schema-engine/forms@0.6.0
    - @schema-engine/layout@0.6.0

## 0.5.3

### Patch Changes

- [#422](https://github.com/schema-engine/schema-engine/pull/422) [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538) Thanks [@andeeplus](https://github.com/andeeplus)! - Breaking rename shipped as a patch, because `useFormInstanceActions` was released in 0.5.0: `useFormInstanceActions` is now `useFormWizard`, with no alias, and it returns `FormWizard` from `@schema-engine/forms`. The `FormInstanceContextValue` type of `@schema-engine/forms-react/hooks` is removed; use `FormWizard`.

- [#429](https://github.com/schema-engine/schema-engine/pull/429) [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75) Thanks [@andeeplus](https://github.com/andeeplus)! - The slot schemas of a recipe spec can be any Standard Schema that validates synchronously: Zod Mini, Valibot or one you write with `standardSchema`. `defineProtocolRecipeSpec` and `defineRecipeSpec` build the view schema themselves, so a spec no longer needs `zod/mini`. A recipe registration carries the slot schemas as `slotSchemas`, and `createRecipeRegistry` (so `createFormEngine`) throws when they do not list exactly the recipe's `slots`, or one is not a Standard Schema. `bindRecipe`, `readSlotConfig`, `getSlotConfig`, `defineFormRecipe`, `defineRecipe` (React and Radiant), `useViewConfig` and `RadiantRecipePayload` take any Standard Schema instead of a Zod one. Specs with Zod Mini slot schemas need no change: the same call gives the same types for `view`, `slotDefaults` and `getSlotConfig`, and the same JSON Schema. In the JSON Schema export, a Zod slot is exported in full, a slot that provides Standard JSON Schema (`~standard.jsonSchema`) is exported as what it returns, and any other slot (Valibot, or a hand-written one without `jsonSchema`) is listed as an open object (`additionalProperties: {}`) with the `appearance` values the recipe declares for it. `@schema-engine/forms-react` and `@schema-engine/forms-radiant` now depend on `@standard-schema/spec` for these types.

    Breaking, and shipped as a patch while the packages have no users outside this repository:

    - `spec.schema` and `recipe.schema` are no longer Zod schemas, so `.parse`, `.safeParse`, `.shape` and passing them to `z.toJSONSchema`, `z.extend` or `z.safeExtend` fail. Validate with `safeParseStandardSchema(spec.schema, view)` from `@schema-engine/registry` (or `safeParseNode`), get a JSON Schema from the forms engine (`describeRecipe`, `generateJSONSchemaCollection`), and compose from `spec.slotSchemas`.
    - `RecipeViewSchema<TType, TSlots>` is now a `StandardSchemaV1<Input, Output>`, not a `ZodMiniObject`. Read its types with `StandardSchemaV1.InferInput` and `InferOutput`.
    - `appearanceAxes` on a slot whose schema input has no `appearance` key is a compile error, for every slot schema and not only strict Zod objects. A non-strict `z.object` slot without an `appearance` key used to pass, because it dropped the key instead of rejecting it; it now fails to compile. The runtime check that probed the schema for the key is gone, since Standard Schema reports no issue codes to probe with, and `resolveRecipeView` removes `appearance` before the slot schema parses. A spec cast past the types now fails only at compile time. Migration: add `appearance: z.optional(AppearanceConfigSchema)` (or the library's equivalent) to the slot schema, or use a loose object; a hand-written slot states its input type with `standardSchema<TOutput, TInput>`.
    - Messages changed. A key the recipe does not declare is an issue at that key (`Recipe 'x' does not accept view key 'y'. Allowed: ...`) and not an `unrecognized_keys` issue at the view. A bad `slotDefaults` entry reads `slotDefaults.<slot> is invalid: <path>: <message>`, with the message of the slot library and the offending key in the path (an unknown key a library reports on the object, as Zod does, is named at the key).

- [#425](https://github.com/schema-engine/schema-engine/pull/425) [`2b3ae61`](https://github.com/schema-engine/schema-engine/commit/2b3ae61d13c8a8dfaead4d3fef1d74e2566c2011) Thanks [@andeeplus](https://github.com/andeeplus)! - Under a layout theme with `grid: { query: 'container' }`, both renderers wrap each grid (a step's, and the inner grid of each fieldset and array row) in an element with the `se-grid-container` class, so the breakpoints follow the width of the grid's wrapper and a nested grid follows its own. A theme that queries the window renders the markup it always did. `ChildGrid`, exported from `@schema-engine/forms-react/primitives` and `@schema-engine/forms-radiant/primitives`, lays out the children of a container element you write: it renders the grid and, under a container theme, its wrapper. `useChildGridProps` (forms-react) and `mergeChildrenGridHost` (forms-radiant) are removed from the public API: use `ChildGrid`, which renders the same grid and, under a container theme, the wrapper its breakpoints need (a breaking removal shipped as a patch, like the `useFormWizard` rename). The shadcn registry's fieldset and array rows use `ChildGrid`. The Radiant stylesheet drops a `form.rui-form:has(> .se-form-elements)` rule that no markup matched.

- [#426](https://github.com/schema-engine/schema-engine/pull/426) [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375) Thanks [@andeeplus](https://github.com/andeeplus)! - A fieldset with `grid: { subgrid: true }` lays its fields on the column tracks and gap of the grid it sits in, so they line up with the fields around it. `ChildGrid` takes either `elements` or `subgrid` (passing both is a type error) for a container you write: with `subgrid` it renders the grid with the `se-subgrid` class, no inline track variables and, in container mode, no `se-grid-container` wrapper. A `ChildGrid` without it, and a step's grid, count the widths of the children of a subgrid element among their own. In both renderers a subgrid fieldset is a `div` with `role="group"` labelled by its legend, instead of a `<fieldset>`, because Chromium cannot make a fieldset a subgrid; the shadcn registry adds a `FieldLegend` primitive for it. The Radiant one keeps the fieldset's border and padding, so its legend is a heading row rather than a gap in the border, and the first and last columns are inset by that border and padding. A subgrid fieldset behind a constraint puts the class on the constraint host too. Forms without `subgrid` render the markup they did.
- Updated dependencies [[`5220973`](https://github.com/schema-engine/schema-engine/commit/5220973b4ef4a1c766deae90754448d0354f7c3c), [`bd9ad38`](https://github.com/schema-engine/schema-engine/commit/bd9ad38ce401866f163b102c131ecd2ff9e19538), [`8c6eb8b`](https://github.com/schema-engine/schema-engine/commit/8c6eb8b24e431faed08eaa31d815e364557a310b), [`73787a2`](https://github.com/schema-engine/schema-engine/commit/73787a276e113037ad03122a90ef880ef936d0e4), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`5311534`](https://github.com/schema-engine/schema-engine/commit/5311534a1d22902fa95174e455bbcafa0f38eda2), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`61750ae`](https://github.com/schema-engine/schema-engine/commit/61750ae1c1739331d93590d4b745cff7847fdbcc), [`81147d5`](https://github.com/schema-engine/schema-engine/commit/81147d5b685f74ea6aecff1ec9cc803808ec284f), [`a2a2fc7`](https://github.com/schema-engine/schema-engine/commit/a2a2fc7360c46c2b25c78ed259173434a5ea8ccf), [`d021fff`](https://github.com/schema-engine/schema-engine/commit/d021fffd529ad3aeb8c90446de76a0d199dfa375), [`ea85297`](https://github.com/schema-engine/schema-engine/commit/ea85297cf18cb1c4d267d57d0637c29a0eedde30), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75)]:
    - @schema-engine/forms@0.5.3
    - @schema-engine/layout@0.5.2

## 0.5.2

### Patch Changes

- Updated dependencies []:
    - @schema-engine/forms@0.5.2

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.
- Updated dependencies [[`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39), [`31caacb`](https://github.com/schema-engine/schema-engine/commit/31caacb15911743031a4fd79ba5453a2003d9927), [`174a427`](https://github.com/schema-engine/schema-engine/commit/174a42755c3295a34d3e7a2c35c2be6616158433)]:
    - @schema-engine/layout@0.5.1
    - @schema-engine/forms@0.5.1
