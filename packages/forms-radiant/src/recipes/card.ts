import { cardSpec } from '@schema-engine/forms/recipes/built-in';
import { StepHeaderBlock } from '../components/blocks/step-header.js';
import { FormActionsBlock } from '../components/blocks/form-actions.js';
import { CardShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const CardRecipe = defineRecipe(cardSpec, {
	shell: CardShell,
	slots: { header: StepHeaderBlock, actions: FormActionsBlock },
});
