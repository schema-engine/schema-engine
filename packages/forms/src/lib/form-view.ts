import type { FormConfigView } from './normalized-form-config.js';
import type { RecipeKind } from '../recipes/protocol.js';

/** Default `view.$type` for multi-step forms that omit `view`; see `createFormEngine({ defaultWizardRecipe })`. */
export const DEFAULT_WIZARD_RECIPE = 'bare-controls';

/**
 * The grid that lays out a step's fields: the step's own `grid`, else the form's.
 *
 * @remarks
 * A step grid replaces the form grid rather than merging with it, because a
 * template such as `areas` names specific fields. The one place the rule lives,
 * so validation and every renderer agree on it.
 */
export function stepGrid<TGrid>(
	config: { readonly grid?: TGrid | undefined },
	step: { readonly grid?: TGrid | undefined },
): TGrid | undefined {
	return step.grid ?? config.grid;
}

/**
 * Whether a form shows every step on one page, given the recipe its `view` selects (`undefined` without a view).
 *
 * @remarks
 * Only a single-step recipe does. A form with no view, such as a multi-step form whose default wizard recipe is not
 * registered, walks its steps one at a time like a wizard without chrome: submit acts as Next before the last step,
 * and only the current step is painted, so a press never acts on a step the user cannot see. The one place the rule
 * lives, so the runtime and every renderer agree on it.
 */
export function isOnePage(recipe: { readonly kind: RecipeKind } | undefined): boolean {
	return recipe?.kind === 'single-step';
}

/**
 * Steps to paint for a normalized form, given the recipe its `view` selects (`undefined` without a view).
 *
 * @remarks
 * Every step on one page when {@link isOnePage}; otherwise only the current step, even when the form has one step.
 */
export function getRenderableSteps<T extends FormConfigView>(
	config: T,
	currentStep: string,
	recipe: { readonly kind: RecipeKind } | undefined,
): T['steps'] {
	if (isOnePage(recipe)) return config.steps;
	const step = config.steps.find(({ id }) => id === currentStep) ?? config.steps[0];
	return step ? [step] : [];
}

/**
 * Assert an engine is available to normalize authoring input or JSON.
 *
 * The canonical entry point for render hosts (React `FormRenderer`, Radiant
 * `FormProvider`): normalize once at the boundary, then pass the frozen
 * normalized config down. Renderers must not accept authoring input.
 */
export function assertFormEngine<E extends { validateForm: (config: unknown) => unknown }>(
	engine: E | undefined,
	config: FormConfigView,
): asserts engine is E {
	if (!engine) {
		throw new Error(
			config.view?.$type
				? `Form '${config.id}' uses view '${config.view.$type}' but no FormEngine was supplied.`
				: `Form '${config.id}' cannot be normalized without a FormEngine.`,
		);
	}
}
