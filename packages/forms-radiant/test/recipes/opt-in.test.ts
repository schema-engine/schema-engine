import { createFormEngine, FormValidationError } from '@schema-engine/forms';
import { describe, expect, test, vi } from 'vitest';
import { BareControlsRecipe, WizardRecipe, radiantRecipes } from '@/recipes';
import { schemaFormRegistrations } from '@/registrations';

const twoSteps = [
	{ id: 'first', title: 'First', elements: [] },
	{ id: 'second', title: 'Second', elements: [] },
];

describe('the Radiant recipes are opt-in', () => {
	test('an engine binds no recipe unless it is passed one', () => {
		expect([...createFormEngine({ elements: schemaFormRegistrations }).recipes.keys()]).toEqual([]);
		expect([...createFormEngine({ recipes: [WizardRecipe] }).recipes.keys()]).toEqual(['wizard']);
		expect(createFormEngine({ recipes: radiantRecipes }).recipes.size).toBe(radiantRecipes.length);
	});

	test('a view of a recipe the engine does not hold is a config error that names the recipe and says to pass it', () => {
		const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: [BareControlsRecipe] });
		const result = engine.safeValidateForm({ id: 'f', view: { $type: 'wizard' }, steps: twoSteps });

		expect(result.success).toBe(false);
		expect(() => engine.validateForm({ id: 'f', view: { $type: 'wizard' }, steps: twoSteps })).toThrow(
			FormValidationError,
		);
		expect(!result.success && result.issues.map(({ path, message }) => ({ path, message }))).toEqual([
			{
				path: ['view', '$type'],
				message: "No registration for $type 'wizard'. Register it with createFormEngine({ recipes: [...] }).",
			},
		]);
	});

	test('a multi-step form with no view and no wizard recipe warns, naming the recipe to register', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		try {
			const engine = createFormEngine({ elements: schemaFormRegistrations });
			engine.validateForm({ id: 'no-view', steps: twoSteps });

			expect(warn.mock.calls.flat().join(' ')).toContain("no 'bare-controls' recipe is registered");
		} finally {
			warn.mockRestore();
		}
	});

	test('a multi-step form with no view takes the bare-controls recipe once it is passed', () => {
		const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: [BareControlsRecipe] });

		expect(engine.validateForm({ id: 'no-view', steps: twoSteps }).view).toMatchObject({ $type: 'bare-controls' });
	});
});
