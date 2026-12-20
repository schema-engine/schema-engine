import { heroBackgroundSpec } from '@schema-engine/forms/recipes/built-in';
import { StepHeaderBlock } from '../components/blocks/step-header.js';
import { FormActionsBlock } from '../components/blocks/form-actions.js';
import { HeroShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const HeroBackgroundRecipe = defineRecipe(heroBackgroundSpec, {
	shell: HeroShell,
	slots: { header: StepHeaderBlock, actions: FormActionsBlock },
});
