import { wizardSpec } from '@schema-engine/forms/recipes/built-in';
import { StepHeaderBlock } from '../components/blocks/step-header.js';
import { StepIndicatorsBlock } from '../components/blocks/step-indicators.js';
import { WizardActionsBlock } from '../components/blocks/wizard-actions.js';
import { StackShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const WizardRecipe = defineRecipe(wizardSpec, {
	shell: StackShell,
	slots: { header: StepHeaderBlock, progress: StepIndicatorsBlock, actions: WizardActionsBlock },
});
