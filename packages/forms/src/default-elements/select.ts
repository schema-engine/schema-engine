import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { ChoiceOptionSchema, ChoiceOptionsSchema, optionList, optionValue } from './option-value.js';

/** The option of a `select`: {@link ChoiceOptionSchema}. */
export const SelectOptionSchema = ChoiceOptionSchema;

export const SelectFieldExtensionSchema = z.object({
	options: z._default(ChoiceOptionsSchema.check(z.describe('Available options for the select field')), []),
	multiple: z.optional(z.boolean()),
	autoComplete: z.optional(z.string()),
	autoFocus: z.optional(z.boolean()),
	size: z.optional(z.int().check(z.positive())),
});

export const SelectFieldConfigSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('select'),
	...SelectFieldExtensionSchema.shape,
});

export type SelectOption = z.infer<typeof SelectOptionSchema>;
export type SelectFieldExtension = z.infer<typeof SelectFieldExtensionSchema>;
export type SelectFieldConfig = z.infer<typeof SelectFieldConfigSchema>;

/** The value a select writes: the value of the chosen option, as the option declares it, or a list of them with `multiple` ({@link optionValue}, {@link optionList}). */
export const selectFieldValue = (
	config: Pick<SelectFieldConfig, 'multiple'> & { readonly options: SelectFieldConfig['options'] | undefined },
): z.ZodMiniType<string | number | Array<string | number>> =>
	config.multiple ? optionList(config.options) : optionValue(config.options);

/** The contract of the `select` element: what every renderer of it agrees on. */
export const SelectElementContract = defineInputContract({
	$type: 'select',
	appearanceAxes: ['size'],
	schema: SelectFieldConfigSchema,
	bindable: ['options'],
	value: selectFieldValue,
	metadata: {
		name: 'Select Field',
		description: 'Dropdown select field for choosing from one or more options',
		category: 'input',
	},
});
