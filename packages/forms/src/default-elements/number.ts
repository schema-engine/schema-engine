import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { numberInRange, numberRangeRules, type NumberRange } from './number-range.js';
import { stepBase } from '../lib/number-step.js';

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
 * The range of a number field: its `min`, `max` and `step`, the steps counted from `min`, else from a numeric
 * `defaultValue`, as a native number input counts them from its `value` attribute (which Forms Radiant writes from the
 * default), else from 0 (`stepBase`).
 */
const numberFieldRange = ({
	min,
	max,
	step,
	defaultValue,
}: Pick<NumberFieldConfig, 'min' | 'max' | 'step' | 'defaultValue'>): NumberRange => ({
	min,
	max,
	step,
	base: stepBase({ min, defaultValue }),
});

/**
 * The value a number field writes: a number within its range ({@link numberFieldRange}). An empty field writes `''`,
 * which only an optional field may hold.
 */
export const numberFieldValue = (config: Pick<NumberFieldConfig, 'min' | 'max' | 'step' | 'defaultValue'>) =>
	numberInRange(numberFieldRange(config));

/** The contract of the `number` element: what every renderer of it agrees on. */
export const NumberElementContract = defineInputContract({
	$type: 'number',
	appearanceAxes: ['size'],
	schema: NumberFieldConfigSchema,
	value: numberFieldValue,
	derivedRules: (config) => numberRangeRules(numberFieldRange(config)),
	metadata: {
		name: 'Number Field',
		description: 'Number input field for numeric values',
		category: 'input',
	},
});
