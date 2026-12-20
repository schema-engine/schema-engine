/**
 * What an app that publishes declarations of its own exports from the package: its registrations, recipes and engines,
 * whose types are inferred. `scripts/check-dist-types.ts` compiles it with `declaration` on, so a type no entry of the
 * package exports, which such an app could not name, is an error. Run via: pnpm check:dist-types, after `build:lib`.
 */
import { createFormEngine } from '@schema-engine/forms';
import { radiantRecipes, schemaFormRegistrations, WizardRecipe } from '@schema-engine/forms-radiant';
import { lazySchemaFormRegistrations } from '@schema-engine/forms-radiant/registrations/lazy';

export const registrations = schemaFormRegistrations;
export const lazyRegistrations = lazySchemaFormRegistrations;
export const recipes = radiantRecipes;
export const app = [...schemaFormRegistrations, ...radiantRecipes];
export const wizardEngine = createFormEngine({ elements: schemaFormRegistrations, recipes: [WizardRecipe] });
export const fullEngine = createFormEngine({ elements: schemaFormRegistrations, recipes: radiantRecipes });
