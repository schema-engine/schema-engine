---
'@schema-engine/forms-radiant': minor
---

The entries follow the renderer layout shared with forms-react: `.`, `/primitives`, `/debugger` and `/debugger.css` mean the same in both, and forms-radiant adds `/registrations` and `/index.css`. Each export has one import path.

- What you build elements and recipes from is on `@schema-engine/forms-radiant/primitives`. `defineRecipe`, `FormElements`, `FormElementsProps`, `FormShellProps`, `FormShellComponent`, `FormMeta` and the `RadiantRecipeAdapterPayload`, `RadiantRecipePayload` and `RadiantRecipeSlotFactory` types move there from the package root. `formInstanceContext`, `formEngineContext` and their `FormInstanceContextValue` and `FormEngineContextValue` types, `combineHandlers` and `mergeFieldGridHost` move there from `/contexts` and `/hooks`, which are removed. Importing `defineRecipe` no longer loads the built-in recipes.
- `FormDebugger`, `FormDebuggerElement` and `FormDebuggerProps` move from the package root to `@schema-engine/forms-radiant/debugger`, and their styles move out of `index.css` into `@schema-engine/forms-radiant/debugger.css`. An app that does not render the debugger no longer registers `se-form-debugger`, loads its badge or ships its styles.
- `FormInstance` and `RecipeRenderer` are no longer exported: render forms with `FormRenderer`.
- `defineRecipeSpec` and `DEFAULT_WIZARD_RECIPE` are no longer re-exported from the root: import them from `@schema-engine/forms/recipes` and `@schema-engine/forms`.

```diff
- import { defineRecipe, defineRecipeSpec, DEFAULT_WIZARD_RECIPE, type FormShellProps, FormDebugger } from '@schema-engine/forms-radiant';
- import { formInstanceContext } from '@schema-engine/forms-radiant/contexts';
- import { combineHandlers } from '@schema-engine/forms-radiant/hooks';
+ import { defineRecipe, type FormShellProps, formInstanceContext, combineHandlers } from '@schema-engine/forms-radiant/primitives';
+ import { FormDebugger } from '@schema-engine/forms-radiant/debugger';
+ import { defineRecipeSpec } from '@schema-engine/forms/recipes';
+ import { DEFAULT_WIZARD_RECIPE } from '@schema-engine/forms';
```

```css
@import '@schema-engine/forms-radiant/index.css';
/* only while debugging */
@import '@schema-engine/forms-radiant/debugger.css';
```
