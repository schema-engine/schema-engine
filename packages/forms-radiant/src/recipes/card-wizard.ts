import { cardWizardSpec } from '@schema-engine/forms/recipes/built-in';
import { StepHeaderBlock } from '../components/blocks/step-header.js';
import { MinimalProgressBlock } from '../components/blocks/minimal-progress.js';
import { WizardActionsBlock } from '../components/blocks/wizard-actions.js';
import { CardShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const CardWizardRecipe = defineRecipe(cardWizardSpec, {
	shell: CardShell,
	slots: { header: StepHeaderBlock, progress: MinimalProgressBlock, actions: WizardActionsBlock },
});
