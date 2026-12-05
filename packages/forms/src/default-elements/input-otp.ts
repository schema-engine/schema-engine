import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import type { BaseValidationRule, MinLengthRule } from '../schemas/validation/types.js';
import { defineInputContract } from './define-contract.js';

export const InputOTPFieldExtensionSchema = z.object({
	length: z.optional(z._default(z.int().check(z.positive()), 6)),
	autoFocus: z.optional(z.boolean()),
	pattern: z.optional(z._default(z.enum(['numeric', 'alphanumeric']), 'numeric')),
	disabled: z.optional(z.boolean()),
	incompleteMessage: z.optional(z.string()),
});

/**
 * Adds the complete-code rule, `{ $type: 'minLength', id: 'complete-code', value: length }`, when the author wrote no
 * `minLength` rule of their own. The schema of `input-otp` runs it; a schema of your own for an OTP
 * element can pipe into it the same way.
 *
 * @remarks
 * The code is the filled slots joined, so one with a gap is a shorter string and would otherwise pass as complete.
 * A longer code is no partial code but a broken control, which the value declaration refuses. The rule is worded
 * like any other: its issue is `{ type: 'minLength', ruleId: 'complete-code', params: { minLength } }` for the
 * engine's `formatIssue`, and `incompleteMessage` is its `message`, the author's own text. `minLength` skips an empty
 * value, so an empty optional code stays valid and `required` still rejects it.
 */
export function withCompleteCodeRule<
	T extends { length?: number; incompleteMessage?: string; rules?: BaseValidationRule[] },
>(config: T): T {
	if (config.rules?.some((rule) => rule.$type === 'minLength')) return config;
	const complete: MinLengthRule = {
		$type: 'minLength',
		id: 'complete-code',
		value: config.length ?? 6,
		...(config.incompleteMessage === undefined ? {} : { message: config.incompleteMessage }),
	};
	return { ...config, rules: [...(config.rules ?? []), complete] };
}

export const InputOTPFieldConfigSchema = z.pipe(
	z.extend(BaseFieldSchema, {
		$type: z.literal('input-otp'),
		...InputOTPFieldExtensionSchema.shape,
	}),
	z.transform(withCompleteCodeRule),
);

export type InputOTPFieldExtension = z.infer<typeof InputOTPFieldExtensionSchema>;
export type InputOTPFieldConfig = z.infer<typeof InputOTPFieldConfigSchema>;

/** The value an OTP field writes: the code typed so far, at most `length` characters. */
export const inputOTPFieldValue = (config: Pick<InputOTPFieldConfig, 'length'>) =>
	z.string().check(z.maxLength(config.length ?? 6));

/** The contract of the `input-otp` element: what every renderer of it agrees on. */
export const InputOTPElementContract = defineInputContract({
	$type: 'input-otp',
	appearanceAxes: ['size'],
	schema: InputOTPFieldConfigSchema,
	value: inputOTPFieldValue,
	metadata: {
		name: 'OTP Input',
		description: 'One-time password input field with multiple slots',
		category: 'input',
	},
});
