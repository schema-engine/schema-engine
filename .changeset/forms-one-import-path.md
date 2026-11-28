---
'@schema-engine/forms': minor
---

Each export has one import path, and the root entry exports less. `@schema-engine/forms` and `@schema-engine/forms/recipes` no longer re-export what another package declares. Import `formatIssuePath` from `@schema-engine/registry`, and the three recipe types from `@schema-engine/layout`.

| Before                                                                   | After                                                             |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `import { formatIssuePath } from '@schema-engine/forms'`                 | `import { formatIssuePath } from '@schema-engine/registry'`       |
| `import type { RecipeMetadata } from '@schema-engine/forms/recipes'`     | `import type { RecipeMetadata } from '@schema-engine/layout'`     |
| `import type { RecipeSlotDefaults } from '@schema-engine/forms/recipes'` | `import type { RecipeSlotDefaults } from '@schema-engine/layout'` |
| `import type { RecipeViewSchema } from '@schema-engine/forms/recipes'`   | `import type { RecipeViewSchema } from '@schema-engine/layout'`   |

`defineRecipeSpec` stays on `@schema-engine/forms/recipes` and `DEFAULT_WIZARD_RECIPE` on `@schema-engine/forms`: they are what `@schema-engine/forms-radiant` re-exported, and it no longer does. `@schema-engine/layout` and `@schema-engine/registry` are dependencies of `@schema-engine/forms`, so a project that imports them directly lists them in its own `package.json`.

Removed from the root entry:

| Removed                                                   | Instead                                                                                                                                         |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `ValidateFormOptions`                                     | Nothing: it typed the options of `validateFormConfig`, which is not exported. Validate with `engine.validateForm` or `engine.safeValidateForm`. |
| `markNormalizedFormConfig`, `markNormalizedElementConfig` | `engine.defineForm`, `engine.validateForm` and `engine.validateElement`. Only an engine brands a config, after it validated it.                 |
| `validateRegistrationConfig(schema, config)`              | `safeParseStandardSchema(schema, config)` of `@schema-engine/registry`, which returns `{ success, data }` or `{ success, error }`.              |
| `ValidationElementTree`                                   | `readonly ValidationElement[]`, which the root now exports as a type.                                                                           |

`ValidationRuleError`, which `ValidationRegistry.createSchema` throws for an unregistered rule `$type` or a handler that throws, is exported, so `instanceof` works.
