import type { AnyRecipeRegistration } from '../types/registration.js';
import { DEFAULT_WIZARD_RECIPE } from './form-view.js';
import type { RecipeDescriptor, ViewCatalog } from '../recipes/types.js';

function recipeToDescriptor(recipe: AnyRecipeRegistration, viewSchema?: Record<string, unknown>): RecipeDescriptor {
	return {
		$type: recipe.$type,
		kind: recipe.kind,
		slots: [...recipe.slots],
		metadata: recipe.metadata,
		viewSchema: viewSchema ?? {},
	};
}

export function describeRecipeFromRegistration(
	recipe: AnyRecipeRegistration,
	generateViewSchema?: (recipe: AnyRecipeRegistration) => Record<string, unknown>,
): RecipeDescriptor {
	return recipeToDescriptor(recipe, generateViewSchema?.(recipe));
}

export function describeViewCatalogFromRecipes(
	recipes: readonly AnyRecipeRegistration[],
	generateViewSchema?: (recipe: AnyRecipeRegistration) => Record<string, unknown>,
): ViewCatalog {
	return {
		recipes: recipes.map((recipe) => describeRecipeFromRegistration(recipe, generateViewSchema)),
		rules: {
			noViewSingleStep: 'Omit view for a single-step form to render fields only.',
			noViewMultiStep: `Omit view for a multi-step form and validateForm writes the engine's default wizard recipe as its view (${DEFAULT_WIZARD_RECIPE} unless createFormEngine({ defaultWizardRecipe }) names another). If that recipe is not registered, validateForm still succeeds and warns, then the form shows one step at a time without chrome and submit acts as Next before the last step. To silence the warning, register the ${DEFAULT_WIZARD_RECIPE} recipe, which a renderer that owns navigation binds with its own render, or set an explicit view.$type.`,
			oneViewPerForm:
				'Each form has at most one view. Recipes are code-defined; forms select view.$type and pass slot config.',
		},
	};
}

export function getAuthoringInstructionsFromCatalog(catalog: ViewCatalog): string {
	const lines = [
		'# Schema Engine form authoring',
		'',
		'## Rules',
		`- ${catalog.rules.oneViewPerForm}`,
		`- ${catalog.rules.noViewSingleStep}`,
		`- ${catalog.rules.noViewMultiStep}`,
		'- A wizard recipe shows one step at a time, even when the form has one; a single-step recipe shows every step on one page and submits them together.',
		'- Invalid view.$type or malformed slot config throws at validateForm and render.',
		'- content is engine-owned and never appears in view JSON.',
		'- Slot config has no $type; the recipe fixes block identity.',
		'',
		'## Registered recipes',
		'',
	];

	for (const recipe of catalog.recipes) {
		lines.push(`### ${recipe.$type} (${recipe.kind})`);
		lines.push(`- ${recipe.metadata.description}`);
		lines.push(`- Slots: ${recipe.slots.join(', ') || '(shell only)'}`);
		lines.push('');
	}

	return lines.join('\n');
}
