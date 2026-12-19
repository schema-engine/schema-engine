import { bareControlsSpec } from '@schema-engine/forms/recipes/built-in';
import { WizardActionsBlock } from '../components/blocks/wizard-actions.js';
import { StackShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const BareControlsRecipe = defineRecipe(bareControlsSpec, {
	shell: StackShell,
	slots: { actions: WizardActionsBlock },
});
