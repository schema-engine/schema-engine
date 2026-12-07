import * as z from 'zod/mini';
import { BaseStaticSchema } from '../schemas/base-field.js';
import { defineStaticContract } from './define-contract.js';

export const SubmitButtonSchema = z.extend(BaseStaticSchema, {
	$type: z.literal('submit'),
	label: z._default(z.string(), 'Submit'),
});

export type SubmitButtonConfig = z.infer<typeof SubmitButtonSchema>;

/** The contract of the `submit-button` element: what every renderer of it agrees on. */
export const SubmitButtonElementContract = defineStaticContract({
	$type: 'submit',
	schema: SubmitButtonSchema,
	metadata: {
		name: 'Submit Button',
		description: 'Form submission button that handles submitting state',
		category: 'action',
	},
});
