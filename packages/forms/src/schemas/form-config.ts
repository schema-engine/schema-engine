import * as z from 'zod/mini';
import type { FormActionInput } from '../actions/types.js';
import type { FormDerivationInput } from '../derivations/reference.js';
import { createFormConfigShape, createFormStepSchema, TypedConfigEnvelopeSchema } from './form-config-shape.js';
import type { ElementConfig } from './field-config.js';

export type { FormActionConfig, FormActionInput } from '../actions/types.js';
export { TypedConfigEnvelopeSchema } from './form-config-shape.js';

/** Form view config for an engine's recipe map. */
export type FormViewConfig<TRecipes extends Record<string, unknown> = Record<string, unknown>> =
	string extends keyof TRecipes
		? z.infer<typeof FormViewConfigSchema>
		: [keyof TRecipes] extends [never]
			? never
			: {
					[K in keyof TRecipes & string]: { readonly $type: K } & TRecipes[K] & {
							[key: string]: unknown;
						};
				}[keyof TRecipes & string];

/**
 * Form view configuration schema.
 *
 * Recipe registrations extend this with slot-specific keys (shell, header,
 * progress, actions).
 */
export const FormViewConfigSchema = z.looseObject({
	$type: z.string(),
});

/** Form step schema for multi-step forms - now contains fields directly. */
export const FormStepSchema = createFormStepSchema({
	/**
	 * Element payloads are an existential boundary.
	 * @remarks The owning engine selects and validates their types by `$type`.
	 */
	elements: z.any(),
	actions: TypedConfigEnvelopeSchema,
});

/**
 * The envelope of a derivation entry as a normalized form carries it: its `id` and `$type`, with `inputs` and the keys of
 * the derivation's own schema left as `parseDerivations` checked them.
 */
const FormDerivationEntrySchema = z.looseObject({
	$type: z.string(),
	id: z.string(),
	inputs: z.custom<FormDerivationInput['inputs']>(),
});

/** Complete form configuration schema. */
export const FormConfigSchema = createFormConfigShape({
	/**
	 * Element payloads are an existential boundary.
	 * @remarks The owning engine selects and validates their types by `$type`.
	 */
	elements: z.any(),
	view: FormViewConfigSchema,
	actions: TypedConfigEnvelopeSchema,
	derivations: FormDerivationEntrySchema,
});

/**
 * Envelope used by runtime validation: identity and `$type` tags only.
 * Element, recipe, and action payloads are validated separately via Standard Schema.
 *
 * @remarks
 * A step's elements, the actions of the form and its steps and the form's derivations are left as they arrived
 * (`z.unknown()`): the registry's tree walk narrows the elements from the authored value, so a cycle is reported at its
 * first repeat, `parseActions` narrows each action and `parseDerivations` each derivation. An element, an action or a
 * derivation without a `$type` is that entry's issue and not one of the envelope that stops every deeper check.
 */
export const formConfigEnvelopeSchema = createFormConfigShape({
	elements: z.unknown(),
	view: FormViewConfigSchema,
	actions: z.unknown(),
	derivations: z.unknown(),
});

/** Inferred view config from the runtime schema. */
export type FormViewConfigSchemaOutput = z.infer<typeof FormViewConfigSchema>;

/** Runtime tagged config used inside the validation pipeline before narrowing. */
export type FormTaggedConfig = { $type: string } & Record<string, unknown>;

type InferredStep = z.infer<typeof FormStepSchema>;
type InferredForm = z.infer<typeof FormConfigSchema>;

export type FormConfigEnvelope = Omit<InferredForm, 'steps' | 'view' | 'actions' | 'derivations'> & {
	steps: Array<
		Omit<InferredStep, 'elements' | 'actions'> & {
			elements: unknown[];
			actions?: unknown[];
		}
	>;
	view?: FormViewConfig;
	actions?: unknown[];
	derivations?: unknown[];
};

/** Form step config narrowed to the element and action maps of one engine. */
export type FormStep<
	TElements extends Record<string, unknown> = Record<string, unknown>,
	TActions extends Record<string, unknown> = Record<string, unknown>,
> = Omit<InferredStep, 'elements' | 'actions'> & {
	elements: Array<ElementConfig<TElements>>;
	/**
	 * Actions dispatched after the form's actions on every trigger while this step is current.
	 *
	 * @remarks A field trigger answers with the step that was current when the visit began, and `form_reset` with the first step.
	 */
	actions?: Array<FormActionInput<TActions> | FormActionInput<TActions>[]>;
};

/**
 * The settings a form config carries with defaults: authors may leave them out, and normalization fills
 * `validationMode` with `'onSubmit'`, `reValidateMode` with `'onChange'` and `navigation` with `'linear'`,
 * so a normalized config always has all three.
 */
export type FormValidationModes = Pick<InferredForm, 'validationMode' | 'reValidateMode' | 'navigation'>;

/** Form config narrowed to one engine's registered elements, recipes, and actions. */
export type FormConfig<
	TElements extends Record<string, unknown> = Record<string, unknown>,
	TRecipes extends Record<string, unknown> = Record<string, unknown>,
	TActions extends Record<string, unknown> = Record<string, unknown>,
> = Omit<InferredForm, 'steps' | 'view' | 'actions' | keyof FormValidationModes> &
	Partial<FormValidationModes> & {
		steps: Array<FormStep<TElements, TActions>>;
		view?: FormViewConfig<TRecipes>;
		actions?: Array<FormActionInput<TActions> | FormActionInput<TActions>[]>;
	};
