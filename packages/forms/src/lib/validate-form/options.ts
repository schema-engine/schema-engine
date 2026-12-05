import type { AnyElementRegistration } from '../../types/registration.js';
import type { ActionRegistry, ElementRegistry, RecipeRegistry } from '../../registries/index.js';
import type { LayoutTheme } from '@schema-engine/layout';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { RuleCheck } from '../../schemas/validation/index.js';
import type { SubmissionSchema, SubmissionSchemaConfig } from '../../engine/submission-schema.js';

export type ElementRegistration = AnyElementRegistration;

export interface ValidateFormOptions {
	/** Engine (or other owner) that produced this validation. Required to skip re-validation. */
	owner: object;
	recipes: RecipeRegistry;
	/** `view.$type` written for a multi-step form that omits `view`. Defaults to `DEFAULT_WIZARD_RECIPE`. */
	defaultWizardRecipe?: string;
	elements: ElementRegistry;
	actions: ActionRegistry;
	/** Checks a rule of an element against its registration; the engine passes its validation registry's `check`. */
	checkRule: (rule: { $type: string }) => RuleCheck;
	/** Appearance axes the picks are checked against. Defaults to the built-in `size` and `surface` axes. */
	axes?: LayoutTheme['axes'];
	/** Grid theme the form's grids are checked against, for `columns: 'tracks'`. Defaults to the default layout theme's. */
	grid?: LayoutTheme['grid'];
	/** The submission schema of a config, whose `partial` checks each config default against what its field declares. */
	submissionSchema: (config: SubmissionSchemaConfig) => SubmissionSchema;
	/** The application's schema of the submitted values, which the normalized form carries for the runtime to parse with. */
	values?: StandardSchemaV1;
}
