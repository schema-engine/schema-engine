import type { FormTaggedConfig } from '../../schemas/form-config.js';
import { DEFAULT_WIZARD_RECIPE } from '../form-view.js';
import { resolveRecipeView, type RecipeViewInput } from '@schema-engine/layout';
import { safeParseNode, standardSchema, type NodeLookup, type StandardSchemaIssue } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { AnyRecipeRegistration } from '../../types/registration.js';
import { logger } from '../logger.js';
import type { AppearanceScope } from '../resolve-appearance.js';
import { codedIssue, isTaggedConfig, type FormValidationIssue } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { fromSchemaIssues } from './schema-issues.js';

/**
 * Form ids already warned about, per owner.
 *
 * @remarks
 * A renderer re-validates an inline raw config on every render, so the missing-recipe warning
 * would otherwise repeat for the same form.
 */
const warnedMissingWizardRecipe = new WeakMap<object, Set<string>>();

/**
 * Finds a recipe by the `$type` of the view, with what holds a view of that recipe ({@link viewSchema}).
 *
 * @remarks
 * `safeParseNode` runs the schema only once it has found the recipe, so the view is an object with a registered
 * `$type`. Its issues are relative to the view.
 */
function recipeLookup(
	recipes: ValidateFormOptions['recipes'],
	appearance: AppearanceScope,
): NodeLookup<{ schema: StandardSchemaV1 }> {
	return {
		get(type) {
			const recipe = recipes.get(type);
			return recipe && { schema: viewSchema(recipe, appearance) };
		},
		hint: recipes.hint,
	};
}

/**
 * The schema of a view: the view as `resolveRecipeView` resolves it.
 *
 * @remarks
 * A recipe takes any number of steps: a wizard recipe shows one step at a time, even when there is only one, and a
 * single-step recipe shows every step on one page.
 *
 * The `value as RecipeViewInput` cast relies on the lookup contract: {@link recipeLookup} hands this schema only to
 * `safeParseNode`, which runs it after it has checked that the view is an object with a string `$type`.
 */
function viewSchema(recipe: AnyRecipeRegistration, appearance: AppearanceScope): StandardSchemaV1 {
	return standardSchema((value) => {
		const resolved = resolveRecipeView(recipe, value as RecipeViewInput, appearance);
		const issues: StandardSchemaIssue[] = [...resolved.issues, ...(resolved.schemaIssues ?? [])];
		return issues.length > 0 ? { issues } : { value: resolved.view };
	});
}

export function parseView(
	authored: FormTaggedConfig | undefined,
	form: { id: string; stepCount: number },
	options: Pick<ValidateFormOptions, 'recipes' | 'defaultWizardRecipe' | 'owner'>,
	appearance: AppearanceScope,
): { issues: FormValidationIssue[]; view?: FormTaggedConfig } {
	const { recipes } = options;
	const stepCount = form.stepCount;
	if (stepCount === 0) {
		return { issues: [codedIssue(['steps'], 'Form must have at least one step.', 'forms/no-steps', {})] };
	}
	let view = authored;
	if (!view) {
		if (stepCount < 2) return { issues: [] };
		const defaultRecipe = options.defaultWizardRecipe ?? DEFAULT_WIZARD_RECIPE;
		if (!recipes.get(defaultRecipe)) {
			const warned = warnedMissingWizardRecipe.get(options.owner) ?? new Set<string>();
			warnedMissingWizardRecipe.set(options.owner, warned);
			if (warned.has(form.id)) return { issues: [] };
			warned.add(form.id);
			logger.warn(
				`Form '${form.id}' has ${stepCount} steps but no '${defaultRecipe}' recipe is registered. The form shows one step at a time without a view layout, and submit acts as Next before the last step. Register the '${defaultRecipe}' recipe with createFormEngine({ recipes: [...] }), or set an explicit view.$type. A renderer that owns navigation binds it with its own render: defineFormRecipe(builtInRecipeSpecs['${defaultRecipe}'], render), from @schema-engine/forms/recipes and @schema-engine/forms/recipes/built-in.`,
			);
			return { issues: [] };
		}
		view = { $type: defaultRecipe };
	}

	const parsed = safeParseNode(recipeLookup(recipes, appearance), view, { path: ['view'] });
	if (!parsed.success) return { issues: fromSchemaIssues(parsed.issues, []) };
	return { issues: [], view: isTaggedConfig(parsed.data) ? parsed.data : view };
}
