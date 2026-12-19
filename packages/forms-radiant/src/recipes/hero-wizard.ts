import { heroWizardSpec } from '@schema-engine/forms/recipes/built-in';
import { StepHeaderBlock } from '../components/blocks/step-header.js';
import { MinimalProgressBlock } from '../components/blocks/minimal-progress.js';
import { WizardActionsBlock } from '../components/blocks/wizard-actions.js';
import { HeroShell } from '../components/shells/shells.js';
import { defineRecipe } from './define-recipe.js';

export const HeroWizardRecipe = defineRecipe(heroWizardSpec, {
	shell: HeroShell,
	slots: { header: StepHeaderBlock, progress: MinimalProgressBlock, actions: WizardActionsBlock },
});
