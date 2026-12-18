import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { ChoiceOptionSchema, ChoiceOptionsSchema, optionList, optionValue } from './option-value.js';

/** The option of a `combobox`: {@link ChoiceOptionSchema}. */
export const ComboboxOptionSchema = ChoiceOptionSchema;

export const ComboboxFieldExtensionSchema = z.object({
	options: z._default(ChoiceOptionsSchema.check(z.describe('Available options for the combobox field')), []),
	multiple: z.optional(z.boolean()),
	autoComplete: z.optional(z.string()),
	autoFocus: z.optional(z.boolean()),
});

export const ComboboxFieldConfigSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('combobox'),
	...ComboboxFieldExtensionSchema.shape,
});

export type ComboboxOption = z.infer<typeof ComboboxOptionSchema>;
export type ComboboxFieldExtension = z.infer<typeof ComboboxFieldExtensionSchema>;
export type ComboboxFieldConfig = z.infer<typeof ComboboxFieldConfigSchema>;

/** The value a combobox writes: the value of the chosen option, as the option declares it, or a list of them with `multiple` ({@link optionValue}, {@link optionList}). */
export const comboboxFieldValue = (
	config: Pick<ComboboxFieldConfig, 'multiple'> & { readonly options: ComboboxFieldConfig['options'] | undefined },
): z.ZodMiniType<string | number | Array<string | number>> =>
	config.multiple ? optionList(config.options) : optionValue(config.options);

/** The contract of the `combobox` element: what every renderer of it agrees on. */
export const ComboboxElementContract = defineInputContract({
	$type: 'combobox',
	appearanceAxes: ['size'],
	schema: ComboboxFieldConfigSchema,
	bindable: ['options'],
	value: comboboxFieldValue,
	metadata: {
		name: 'Combobox Field',
		description: 'Searchable combobox field for choosing from multiple options with filtering support',
		category: 'input',
	},
});
