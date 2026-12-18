import type { AnyElementRegistration } from '../../types/registration.js';
import type { ActionRegistry, DerivationRegistry, ElementRegistry, RecipeRegistry } from '../../registries/index.js';
import type { LayoutTheme } from '@schema-engine/layout';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { RuleCheck } from '../../schemas/validation/index.js';

export type ElementRegistration = AnyElementRegistration;

export interface ValidateFormOptions {
	/** Engine (or other owner) that produced this validation. Required to skip re-validation. */
	owner: object;
	recipes: RecipeRegistry;
	/** `view.$type` written for a multi-step form that omits `view`. Defaults to `DEFAULT_WIZARD_RECIPE`. */
	defaultWizardRecipe?: string;
	elements: ElementRegistry;
	actions: ActionRegistry;
	/** The derivations a form may name. Without it none is registered, so a form that lists `derivations` is refused. */
	derivations?: DerivationRegistry;
	/** Checks a rule of an element against its registration; the engine passes its validation registry's `check`. */
	checkRule: (rule: { $type: string }) => RuleCheck;
	/** Appearance axes the picks are checked against. Defaults to the built-in `size` and `surface` axes. */
	axes?: LayoutTheme['axes'];
	/** Grid theme the form's grids are checked against, for `columns: 'tracks'`. Defaults to the default layout theme's. */
	grid?: LayoutTheme['grid'];
	/** The application's schema of the submitted values, which the normalized form carries for the runtime to parse with. */
	values?: StandardSchemaV1;
	/**
	 * Refuse what is otherwise only a warning: a constraint whose `field` resolves to no field the config declares is
	 * an issue at the constraint's `field`, and so is an input of a derivation that reads such a field.
	 *
	 * @remarks
	 * Off by default, since a host may render a field the config does not declare (React's `useFormField`) for a
	 * constraint to read. A server that publishes authored forms turns it on, so a dangling reference is a broken form.
	 */
	strict?: boolean;
}
