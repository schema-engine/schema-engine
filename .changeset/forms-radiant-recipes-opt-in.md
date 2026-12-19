---
'@schema-engine/forms-radiant': minor
---

Breaking: `createRadiantFormEngine` is removed, and the Radiant view recipes are opt-in, so an app that names none no longer bundles their shells and blocks (about 20 KiB minified and 5 KiB gzip) and each recipe loads only when you pass it. To upgrade, build the engine with `createFormEngine` from `@schema-engine/forms` and pass the recipes your forms name in `view.$type`, as `createFormEngine({ elements: schemaFormRegistrations, recipes: [WizardRecipe] })` (`radiantRecipes` is all nine); a form whose `view` names a recipe the engine does not hold now fails validation. Check: search your code for `createRadiantFormEngine`, and for each form with a `view` or more than one step, that its recipe (a multi-step form with no `view` needs `BareControlsRecipe`) is in `recipes`.
