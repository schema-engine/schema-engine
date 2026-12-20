import * as z from 'zod/mini';
import { RendererStyleSchema, StepConstraintSchema } from './base-field.js';
import { AppearanceConfigSchema, GridLayoutConfigSchema } from '@schema-engine/layout';

/**
 * Envelope for a registered config object. Per-item Standard Schema validation
 * runs after this parse, keyed by `$type`.
 */
export const TypedConfigEnvelopeSchema = z.looseObject({
	$type: z.string().check(z.minLength(1)),
});

/**
 * The shape of one step.
 *
 * @remarks
 * The object is strict, so a key it does not declare is refused (`forms/unknown-step-key`) and the JSON Schema export
 * closes it with `additionalProperties: false`. Zod leaves a plain object open in the input mode of the export, which is
 * the one an author or an agent reads.
 */
export function createFormStepSchema<
	TElements extends z.ZodMiniType,
	TActions extends z.ZodMiniType,
	TAppearance extends z.ZodMiniType = typeof AppearanceConfigSchema,
>(parts: { elements: TElements; actions: TActions; appearance?: TAppearance }) {
	return z.strictObject({
		id: z.string(),
		title: z.string(),
		description: z.optional(z.string()),
		icon: z.optional(z.string()),
		elements: z.array(parts.elements),
		constraints: z
			.optional(z.array(StepConstraintSchema))
			.check(
				z.describe(
					'Show or hide constraints on fields of earlier steps. A step they hide is skipped: it is passed over and its fields take no part. The first step has none.',
				),
			),
		grid: z
			.optional(z.lazy(() => GridLayoutConfigSchema))
			.check(z.describe("Grid for this step's fields; replaces the form's grid for the step.")),
		className: z.optional(z.string()),
		style: z.optional(RendererStyleSchema),
		appearance: z.optional((parts.appearance ?? AppearanceConfigSchema) as TAppearance),
		actions: z.optional(z.array(z.union([parts.actions, z.array(parts.actions)]))),
	});
}

/**
 * Shared form JSON shape. Element, action, and view slots are injected by
 * callers so envelope validation, authoring schema export, and the public
 * FormConfigSchema stay aligned.
 *
 * @remarks The object is strict, as a step is: a root key it does not declare is `forms/unknown-root-key`, and the
 * export closes the root. `appearance` is the schema of a pick on the form and its steps. It defaults to an open
 * record of axis names to values; an engine passes the schema of its theme's axes, so the JSON
 * Schema export lists them. The parts keep their own types, so the shape is typed by what each caller injects.
 */
export function createFormConfigShape<
	TElements extends z.ZodMiniType,
	TView extends z.ZodMiniType,
	TActions extends z.ZodMiniType,
	TDerivations extends z.ZodMiniType,
	TAppearance extends z.ZodMiniType = typeof AppearanceConfigSchema,
>(parts: { elements: TElements; view: TView; actions: TActions; derivations: TDerivations; appearance?: TAppearance }) {
	return z.strictObject({
		id: z.string().check(z.describe('Unique identifier for the form')),
		title: z.optional(z.string()).check(z.describe('Display title of the form')),
		description: z.optional(z.string()).check(z.describe('Description of the form purpose')),
		steps: z.array(createFormStepSchema(parts)),
		view: z.optional(parts.view),
		grid: z.optional(z.lazy(() => GridLayoutConfigSchema)),
		validationMode: z
			._default(z.enum(['onSubmit', 'onChange', 'onBlur', 'onTouched', 'all']), 'onSubmit')
			.check(z.describe('When a field validates before a check of it has failed.')),
		reValidateMode: z
			._default(z.enum(['onSubmit', 'onChange', 'onBlur']), 'onChange')
			.check(z.describe('When a field validates again once a check of it has run.')),
		navigation: z
			._default(z.enum(['linear', 'free']), 'linear')
			.check(
				z.describe(
					"How freely the stepper moves forward: 'linear' reaches only visited steps and validates the steps on the way, 'free' reaches any step without validating.",
				),
			),
		payload: z
			.optional(z.record(z.string(), z.unknown()))
			.check(
				z.describe(
					'Serializable data that always travels with a submission, such as ids or context. It is never rendered or validated, and a key cannot name a field.',
				),
			),
		className: z.optional(z.string()),
		style: z.optional(RendererStyleSchema),
		appearance: z.optional((parts.appearance ?? AppearanceConfigSchema) as TAppearance),
		actions: z.optional(z.array(z.union([parts.actions, z.array(parts.actions)]))),
		derivations: z
			.optional(z.array(parts.derivations))
			.check(
				z.describe(
					'Computed content: each entry names a registered derivation by $type, with an id and its inputs, each a field path or { $from: id, path? }.',
				),
			),
	});
}
