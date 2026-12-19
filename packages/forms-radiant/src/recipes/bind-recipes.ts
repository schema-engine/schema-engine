import { CardRecipe } from './card.js';
import { SplitScreenRecipe } from './split-screen.js';
import { HeroBackgroundRecipe } from './hero-background.js';
import { BareControlsRecipe } from './bare-controls.js';
import { WizardRecipe } from './wizard.js';
import { SidebarWizardRecipe } from './sidebar-wizard.js';
import { CardWizardRecipe } from './card-wizard.js';
import { HeroWizardRecipe } from './hero-wizard.js';
import { SplitScreenWizardRecipe } from './split-screen-wizard.js';

/** Every built-in recipe. Passing it to `createFormEngine` bundles all their shells and blocks; pass the ones a form names instead. */
export const radiantRecipes = [
	CardRecipe,
	SplitScreenRecipe,
	HeroBackgroundRecipe,
	BareControlsRecipe,
	WizardRecipe,
	SidebarWizardRecipe,
	CardWizardRecipe,
	HeroWizardRecipe,
	SplitScreenWizardRecipe,
] as const;
