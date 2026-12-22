# Schema Engine shadcn registry

The registry ships three component-base ports. Pick the aggregate that matches your shadcn project base. Install only one aggregate per app.

Registry field and recipe components are plain React TSX; consumers compile them with their app `jsx` settings (typically `react-jsx`). Shared registry imports resolve `@schema-engine/forms-react` through its package exports, keeping providers and hooks on the same runtime instance.

Form elements and view recipes live in `registry/shared/forms`. Each base only owns Schema Engine primitives and the wrappers it has to override, which only React Aria has. The sliders are a `slider` primitive per port that renders its library's own parts instead of your `ui/slider`, since shadcn's passes nothing to the thumb a screen reader lands on: style them in the copied `components/ui/schema-engine/components/slider.tsx`, where your changes to `ui/slider` do not reach. A select of several options is one wrapper over a `multiple-select` primitive in the Base UI and Radix ports, since only Base UI's `ui/select` takes several values itself; the React Aria overlay uses React Aria's own multiple selection.
The generated root `registry.json` lists all three ports and resolves each source path from the repository root. Shared implementations remain in `registry/shared`; the catalog selects a base-specific override where one exists. This keeps every source path inside the registry root for the shadcn CLI.

## Base UI (default)

```sh
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form
```

This port supports `@base-ui/react` 1.8 or later: the combobox does not type-check against an older one. The catalog names no version, so `shadcn add` never changes the one an app has. We recommend 1.10 or later, above all if a slider can first render in a hidden part of the page, such as a closed tab: before 1.10, its thumb stays hidden once the slider is shown, until its value changes.

## Radix UI

```sh
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form-radix
```

## React Aria

This port is written against shadcn's React Aria components: `isDisabled` and `onPress` on a button, a `PopoverTrigger` (a `DialogTrigger`) around the trigger and the `Popover`, and a calendar and range calendar of `@internationalized/date` values. It adds `@internationalized/date` and `react-aria-components` to your dependencies. shadcn's own `label` item imports `React` without using it, which fails a project that sets `noUnusedLocals` (the Vite template does) until you remove that import.

Known limits of the React Aria date range: `RangeCalendar` reports a range only when both ends are picked, so Apply keeps the last complete range while a first click waits for its second. With 10 to 12 Nov set, a click on the 20th and Apply gives 10 to 12 Nov back (Base UI and Radix commit the 20th alone), and on an empty field one click leaves Apply disabled, so a one-day range takes two clicks. An optional date and an optional range have a Clear button in the popover, since React Aria's calendars never report an empty value. A React Aria `Button` drops `aria-invalid`, so the date, range and drop zone triggers mark themselves with `data-invalid`.

```sh
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form-aria
```

## One release

Every item names the release it was written for. Its same-repo `registryDependencies` end in `#@schema-engine/registry@<version>`, the tag a release creates, and its `@schema-engine/*` dependencies (`forms`, `forms-react`, `layout`, and the peers of `forms`, `actions` and `registry`) carry `^<version>`. So `shadcn add` brings the items of one release and asks for packages that match them: an app on an older package is upgraded to the release's minor, and the installed files type-check against it. The generator reads the version from the packages, and the Version Packages pull request regenerates `registry.json` with `pnpm registry:generate`, so `main` always holds the release it publishes.

To stay on one release, pin the aggregate to the tag of that release (`@schema-engine/registry@<version>`, listed under the repository's tags); each item it pulls in follows the same tag. This holds for the first release that carries this change and later ones; the registry of an earlier tag names no refs.

```sh
pnpm dlx shadcn@latest add 'schema-engine/schema-engine/schema-form#@schema-engine/registry@<version>'
```

A version is offered only while its registry passes the install check: the pull request that releases it, `next` into `main`, installs all three bases into fresh shadcn apps and is not merged while one of them fails (see [Contributing](../CONTRIBUTING.md#the-registry-install-check)).

The tag is created by the publish job after the merge to `main`. If that job fails, the tag is missing and an install fails with `Could not resolve GitHub ref` until the publish is rerun.

A fix reaches an app when it runs `shadcn add` again for a newer release: shadcn asks before it overwrites a file you edited, and a `^` range in the item moves the packages.

Every form element is also available as an individual item (for example `schema-engine-form-input-radix`). Default visual recipes are a separate aggregate: `schema-engine-form-recipes`, `schema-engine-form-recipes-radix`, or `schema-engine-form-recipes-aria`. Installed Schema Engine source lives under `components/schema-engine/forms`; Schema Engine-owned primitives install under `components/ui/schema-engine/components`.

Shells and blocks are consumer-owned registry source and are selected through explicitly registered `view.$type` recipes.

## Masked input

The copied masked input follows the [shared pattern grammar](https://schema-engine.com/docs/forms/api-reference#masked-input-pattern). Unmasked defaults fill the slots directly. The primitive takes the form's `value` and formats a value it did not report itself, such as a reset or a value set from code, without reporting it back. When the mask or its definitions change, the input reformats the current slot characters and reports a changed value through `onAccept` and `onChange`.

## Recipe styles

A recipe item ships its CSS beside the components, as `registry:file` entries the shadcn CLI copies to the `target` as given (`@components/schema-engine/forms/recipes/recipes.css` and one file per shell and block that has layout, such as `shells/card-shell.css` or `blocks/form-actions.css`). Nothing imports the CSS for you, so import the entry point once in the app's global stylesheet, after Tailwind, into the `components` layer:

```css
@layer theme, base, schema-engine, components, utilities;
@import 'tailwindcss';
@import './components/schema-engine/forms/recipes/recipes.css' layer(components);
```

The path is relative to your global stylesheet: `./components/schema-engine/forms/recipes/recipes.css` from a Vite `src/index.css`, `../components/schema-engine/forms/recipes/recipes.css` from a Next.js `app/globals.css`. The first line places the `schema-engine` layer of the layout theme sheet each form carries after Tailwind's reset and before your components ([Your rules and the theme sheet](https://schema-engine.com/docs/layout/theming#your-rules-and-the-theme-sheet)). The `layer(components)` keeps the recipe rules below Tailwind utilities; without Tailwind, import the file plain. Every rule sits inside `:where()`, so a host class on the same element wins either way. The shells and blocks carry no layout inline (the hero image stays an inline `background-image`, and the progress fill reaches the CSS as the custom property `--se-progress`), and the card shell reads the appearance tokens (`--se-space`, `--se-measure`, `--se-border-width`, `--se-shadow`, `--se-surface-background`) that the form's layout theme declares for the `data-se-size` and `data-se-surface` attributes. The stack shell of the `wizard` recipe reads `--se-space` for its gaps and, once its `shell` picks a `surface`, its padding and the surface tokens (without one it stays frameless); it keeps its 40rem width, so `size` does not widen it. With the built-in axes and no host theme overrides, one `appearance` config gives the same card geometry here as in Radiant.

The control height and the field font size of the `size` axis ship separately, as `controls.css` in the `schema-engine-form-field-primitive` item (every form element and the recipes depend on it), at `components/ui/schema-engine/components/controls.css` in a default setup. Import it **unlayered**, after the layered recipes import:

```css
@layer theme, base, schema-engine, components, utilities;
@import 'tailwindcss';
@import './components/schema-engine/forms/recipes/recipes.css' layer(components);
@import './components/ui/schema-engine/components/controls.css';
```

A control that carries `data-se-control` (the input, masked input, phone input and its country button, number field and its steppers, date and date range triggers, the date segments, the single-select trigger, the single-select combobox input or trigger, the submit button and the wizard buttons) reads `var(--se-control-height, revert-layer)`. `compact` and `comfortable` size it (`1.75rem` and `2.25rem` unless the host sets `--se-control-height-compact` or `--se-control-height-comfortable`); no pick or `default` rolls back to the height of your own `ui` component. It has to be unlayered because a shadcn control sets its height with a Tailwind utility (`h-8`), which outranks every `components` layer rule: only an unlayered rule lets the pick win, and `revert-layer` then returns to the utility when nothing is picked. The cost: while a size is picked, a Tailwind height utility you pass to the control loses to this rule, while an unlayered class of yours still wins (the rule sits in `:where()`). A form that mixes controls with and without the attribute mixes heights, so the multi-select trigger and combobox chips, the textarea, the OTP slots, the checkbox, radio and switch controls and the drop zone are left out on purpose: they are not single-line controls.

## Source trees

Every file resolves the same way: if a base-specific override exists it wins, otherwise the shared implementation is
used. Wrappers and primitives each have their own pair of directories.

| Kind       | Shared implementation        | Base-specific override           |
| ---------- | ---------------------------- | -------------------------------- |
| Wrappers   | `registry/shared/forms`      | `registry/<base>/overlays/forms` |
| Primitives | `registry/shared/primitives` | `registry/<base>/primitives`     |

| Base       | Overrides                                                                                                                           | Aggregate item      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Base UI    | combobox, multiple select, number field, slider                                                                                     | `schema-form`       |
| Radix UI   | combobox, multiple select, number field, slider, popover button                                                                     | `schema-form-radix` |
| React Aria | combobox, number field, slider, phone input, drop zone, date and date range pickers, array elements, wizard blocks + 6 RAC overlays | `schema-form-aria`  |

An override must genuinely differ from the shared file it shadows. `pnpm run registry:check` fails on any override that
is byte-identical to its shared original, so a base cannot accumulate copies that silently drift.

All four trees typecheck here against shadcn's own components. The `@/components/ui/*` and `@/lib/utils` these sources
import belong to the consumer's install, so the repository keeps a copy of what `shadcn add` installs for each base:

| Base       | shadcn components                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| Base UI    | Storybook's kit, [`packages/forms-react/.storybook/ui`](../packages/forms-react/.storybook/ui/README.md) |
| Radix UI   | `registry/radix/ui`                                                                                      |
| React Aria | `registry/aria/ui`                                                                                       |

`cn` is in `packages/forms-react/.storybook/lib/utils.ts`. The shared sources are checked against the Base UI kit. A
prop a real component lacks fails the type check here instead of in a consumer's app. The Radix and React Aria trees
resolve `@/components/ui/*` to their own copies alone, and they type-check every override and every shared file the
aggregate installs, except the shared files an override shadows and the barrels (`registrations.ts`, the `index.ts` files
and `recipes/registrations/`): those import their siblings relatively, so here they would pull in the shared file an
override replaces, and they hold no props of a component (`registry/aria/tsconfig.json`, `registry/radix/tsconfig.json`).
`registry/<base>/type-tests` holds callers written against an earlier primitive, which have to keep typechecking.

The browser tests, Storybook and the docs render the Base UI port. The `radix-*` and `aria-*` tests of
`packages/forms-react/test/registry` run in a project of their own (`browser-radix`, `browser-aria`), where every import,
the shared files' included, resolves to what an app of that port installs (`packages/forms-react/vitest.config.ts`).

Run `pnpm --filter @schema-engine/registry-files check-types` to check all four
registry source configurations; Turbo includes this workspace in `check-types`.

Those checks never see the components shadcn installs. `pnpm check:registry-install -- --base <base|radix|aria>` creates a real shadcn app, installs a base from the checkout, type-checks it and fills and submits every input in a browser; CI runs it for the three bases (see [Contributing](../CONTRIBUTING.md#the-registry-install-check)).

The Radix tests of `packages/forms-react/test/registry/` and three of the React Aria ones (`aria-choice-values`,
`aria-drop-zone-label` and `aria-popovers`) are typechecked against their port's components, by
`packages/forms-react/tsconfig.test-types-radix.json` and `registry/aria/tsconfig.json`: the default test configuration
resolves `@/components/ui/*` to the Base UI kit, whose props differ.
