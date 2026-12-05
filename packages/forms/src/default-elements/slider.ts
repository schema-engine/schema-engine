import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { numberInRange, numberRangeRules, type NumberRange } from './number-range.js';

export const SliderFieldExtensionSchema = z.object({
	min: z._default(z.optional(z.number()), 0),
	max: z._default(z.optional(z.number()), 100),
	step: z._default(z.optional(z.number().check(z.positive())), 1),
	autoFocus: z.optional(z.boolean()),
	orientation: z.optional(z._default(z.enum(['horizontal', 'vertical']), 'horizontal')),
});

export const SliderFieldConfigSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('slider'),
	...SliderFieldExtensionSchema.shape,
});

export type SliderFieldExtension = z.infer<typeof SliderFieldExtensionSchema>;
export type SliderFieldConfig = z.infer<typeof SliderFieldConfigSchema>;

/** The range of a slider: its `min`, `max` and `step`, 0, 100 and 1 when left out, the steps counted from `min`. */
const sliderFieldRange = (config: Pick<SliderFieldConfig, 'min' | 'max' | 'step'>): NumberRange => ({
	min: config.min ?? 0,
	max: config.max ?? 100,
	step: config.step ?? 1,
	base: config.min ?? 0,
});

/** The value a slider writes: a number within its range ({@link sliderFieldRange}). */
export const sliderFieldValue = (config: Pick<SliderFieldConfig, 'min' | 'max' | 'step'>) =>
	numberInRange(sliderFieldRange(config));

/** The contract of the `slider` element: what every renderer of it agrees on. */
export const SliderElementContract = defineInputContract({
	$type: 'slider',
	appearanceAxes: ['size'],
	schema: SliderFieldConfigSchema,
	value: sliderFieldValue,
	derivedRules: (config) => numberRangeRules(sliderFieldRange(config)),
	metadata: {
		name: 'Slider Field',
		description: 'Slider input field for selecting a numeric value within a range',
		category: 'input',
	},
});
