import { radiantRecipes } from '@/recipes/index.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { ValidationPresets, createFormEngine } from '@schema-engine/forms';

export { ValidationPresets };

export const storyFormEngine = createFormEngine({
	elements: schemaFormRegistrations,
	recipes: radiantRecipes,
});

export function getEngine(): typeof storyFormEngine {
	return storyFormEngine;
}

export const defineStoryForm = storyFormEngine.defineForm.bind(storyFormEngine);
