import * as z from 'zod/mini';
import { BaseStaticSchema } from '../schemas/base-field.js';
import { defineStaticContract } from './define-contract.js';

export const SubmissionAlertExtensionSchema = z.object({
	/** Which submission states to show the alert for */
	showOn: z.optional(z.array(z.enum(['idle', 'submitting', 'success', 'error']))),
	autoDismiss: z.optional(
		z
			.number()
			.check(
				z.gte(0),
				z.describe(
					'Milliseconds the success alert stays before it hides. Unset or 0 keeps it. An error or submitting alert never hides by itself.',
				),
			),
	),
	/** Custom success message */
	successMessage: z.optional(z.string()),
	/** Message of an error with no failures, and of a failure with no text. */
	errorMessage: z.optional(z.string()),
	/** Custom message while submitting */
	submittingMessage: z.optional(z.string()),
});

export const SubmissionAlertConfigSchema = z.extend(BaseStaticSchema, {
	$type: z.literal('submission-alert'),
	...SubmissionAlertExtensionSchema.shape,
});

export type SubmissionAlertExtension = z.infer<typeof SubmissionAlertExtensionSchema>;
export type SubmissionAlertConfig = z.infer<typeof SubmissionAlertConfigSchema>;

/** The contract of the `submission-alert` element: what every renderer of it agrees on. */
export const SubmissionAlertElementContract = defineStaticContract({
	$type: 'submission-alert',
	schema: SubmissionAlertConfigSchema,
	metadata: {
		name: 'Submission Alert',
		description: 'Displays form submission status (submitting, success, error)',
		category: 'content',
	},
});
