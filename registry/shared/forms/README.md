# Form elements

Consumer-owned Schema Engine form fields for a [shadcn](https://ui.shadcn.com) app, shared by the Base UI, Radix and React Aria ports. The commands below install the Base UI port; [the registry README](../../README.md) covers the others. Resolve the renderer and hooks through `@schema-engine/forms-react` package exports; mixing source aliases with built package imports creates separate provider contexts.

Install from this GitHub registry:

```bash
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-form
```

Or install one field:

```bash
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-engine-form-input
```

Install the default visual recipes separately when a form uses a supplied `view.$type`:

```bash
pnpm dlx shadcn@latest add schema-engine/schema-engine/schema-engine-form-recipes
```

The recipes item also copies the recipe stylesheets (`recipes/recipes.css` and one file per shell and block, beside its component: every rule is a `:where()` rule, so your own class beats it, and the Tailwind classes left on the components are mostly colours and type from your shadcn theme, plus the few that override a shadcn `Button`). Import the entry point once in your global stylesheet, after Tailwind and into the `components` layer so Tailwind utilities and your own classes win:

```css
@layer theme, base, schema-engine, components, utilities;
@import 'tailwindcss';
@import './components/schema-engine/forms/recipes/recipes.css' layer(components);
```

The path is relative to your global stylesheet: `./components/schema-engine/forms/recipes/recipes.css` from a Vite `src/index.css`, `../components/schema-engine/forms/recipes/recipes.css` from a Next.js `app/globals.css`.

The field primitive, which every element and the recipes depend on, also copies `controls.css`: it gives the controls that carry `data-se-control` the control height of the `size` axis and a field that carries a `size` pick its `--se-font-size`. Import it once, **unlayered**, after the layered recipes import, so it outranks the Tailwind height utility on your `ui` controls (see [the registry README](../../README.md#recipe-styles)):

```css
@import './components/ui/schema-engine/components/controls.css';
```

Files land under `@components/schema-engine/forms`. Schema Engine primitives (field chrome, phone, dropzone, chips combobox) land under `@ui/schema-engine/components`. Official shadcn primitives (`button`, `input`, `select`, …) stay on the shadcn registry.

Register everything with the generated barrel:

```typescript
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { schemaFormRecipeRegistrations } from '@/components/schema-engine/forms/recipes/registrations';

const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: schemaFormRecipeRegistrations });
```

`FormSelect` is single-select. Use `FormCombobox` with `multiple` for chips-based multi-selection.

`FormSubmissionAlert` hides a success alert after `autoDismiss` milliseconds. Without `autoDismiss`, or with 0, the alert stays, and an error or submitting alert never hides by itself, as in Forms Radiant. An error alert lists the text of each submission failure (the form's `formatIssue`, else the failure's `message`, such as a Problem Details `detail` the server gave the form), and `errorMessage` for a failure with no text, as in Forms Radiant.

## Source

- Form elements: `registry/shared/forms` (a base may override one in `registry/<base>/overlays/forms`)
- Primitives: `registry/shared/primitives` (a base may override one in `registry/<base>/primitives`)
- Catalog: root `registry.json` (generated from `scripts/generate-schema-engine-registry.ts`)

Each copied field item holds its widget, its `form-*.types.ts` and its registration. The schema, metadata and value declaration of an element are its contract in `@schema-engine/forms/default-elements`, shared with every other renderer: `form-*.types.ts` re-exports them next to the item's props type, and the registration spreads the contract into `defineInput` with the item's `render`. Bumping `@schema-engine/forms` therefore updates the schema; the widgets are still yours to change. To change a schema, replace `schema` in the registration (`defineInput({ ...CheckboxElementContract, schema: MyCheckboxSchema, render })`) or write a registration of your own. `date` and `date-range` have no shared contract, so their schemas are still copied with the item.

Field schemas are authoring contracts for the copied wrappers. Wrappers pass only supported control props to DOM primitives, so schema metadata such as `$type`, rules, and layout configuration stays in the form renderer. Forward extra control attributes (`data-testid`, `enterKeyHint`, and similar) through `htmlAttributes` on the field config rather than spreading the field object onto the control.

The registry includes `date` and `date-range` fields that Radiant does not ship; do not assume every default `$type` exists on every renderer.

The [input registrations](inputs/README.md) declare array container semantics
for the engine's shared field traversal.
