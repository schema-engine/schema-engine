import { splitScreenSpec } from '@schema-engine/forms/recipes/built-in';
import { FormActionsBlock } from '../components/blocks/form-actions.js';
import { SplitScreenShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const SplitScreenRecipe = defineRecipe(splitScreenSpec, {
	shell: SplitScreenShell,
	slots: { actions: FormActionsBlock },
});
