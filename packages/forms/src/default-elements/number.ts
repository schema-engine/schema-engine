import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { numberInRange } from './number-range.js';

export const NumberFieldExtensionSchema = z.object({
	min: z.optional(z.number()),
	max: z.optional(z.number()),
	step: z.optional(z.number().check(z.positive())),
	autoComplete: z.optional(z.string()),
	autoFocus: z.optional(z.boolean()),
	inputMode: z.optional(z.enum(['none', 'text', 'decimal', 'numeric', 'tel', 'search', 'email', 'url'])),
});

export const NumberFieldConfigSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('number'),
	...NumberFieldExtensionSchema.shape,
});

export type NumberFieldExtension = z.infer<typeof NumberFieldExtensionSchema>;
export type NumberFieldConfig = z.infer<typeof NumberFieldConfigSchema>;

/**
 * The value a number field writes: a number within the `min` and `max` it declares, a whole number of `step`s from
 * `min`. An empty field writes `''`, which only an optional field may hold.
 *
 * @remarks
 * Without `min` the grid starts at a numeric `defaultValue`, as a native number input starts it at its `value`
 * attribute, which Forms Radiant writes from the default.
 */
export const numberFieldValue = ({
	min,
	max,
	step,
	defaultValue,
}: Pick<NumberFieldConfig, 'min' | 'max' | 'step' | 'defaultValue'>) =>
	numberInRange({ min, max, step, base: typeof defaultValue === 'number' ? defaultValue : undefined });

/** The contract of the `number` element: what every renderer of it agrees on. */
export const NumberElementContract = defineInputContract({
	$type: 'number',
	appearanceAxes: ['size'],
	schema: NumberFieldConfigSchema,
	value: numberFieldValue,
	metadata: {
		name: 'Number Field',
		description: 'Number input field for numeric values',
		category: 'input',
	},
});
