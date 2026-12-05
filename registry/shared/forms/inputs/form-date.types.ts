import * as z from 'zod/mini';
import { BaseFieldSchema, type DerivedRule } from '@schema-engine/forms';

export const DateFieldExtensionSchema = z.object({
	placeholder: z.optional(z.string()),
	dateFormat: z.optional(z.string()),
	min: z.optional(z.string()),
	max: z.optional(z.string()),
	autoFocus: z.optional(z.boolean()),
});

export const DateFieldSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('date'),
	...DateFieldExtensionSchema.shape,
});

export type DateFieldConfig = z.infer<typeof DateFieldSchema>;

export type DateFieldProps = DateFieldConfig & {
	onChange?: (value: string) => void;
	onBlur?: () => void;
	onFocus?: () => void;
};

export const dateFieldExample: DateFieldConfig = {
	$type: 'date',
	name: 'startDate',
	label: 'Start date',
	description: 'Select a date',
	placeholder: 'Pick a date',
};

/** The value a date field writes: an ISO date. */
export const dateFieldValue = () => z.string();

/** The rule a date field derives: `{ $type: 'date' }`, which any blocking `date` rule the author writes takes the place of. */
export const dateFieldRules = (): DerivedRule[] => [
	{ rule: { $type: 'date' }, attribute: '$type', heldBy: () => true },
];
