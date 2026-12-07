import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import type { MinLengthRule } from '../schemas/validation/types.js';
import { valueHolds, type DerivedRule } from '../schemas/validation/utils.js';
import { defineInputContract } from './define-contract.js';

export const InputOTPFieldExtensionSchema = z.object({
	length: z.optional(z._default(z.int().check(z.positive()), 6)),
	autoFocus: z.optional(z.boolean()),
	/**
	 * @remarks Not `pattern`, which in the DOM is a regular expression: this picks the characters a slot accepts.
	 */
	allowedCharacters: z.optional(z._default(z.enum(['numeric', 'alphanumeric']), 'numeric')),
	disabled: z.optional(z.boolean()),
	incompleteMessage: z.optional(z.string()),
});

export const InputOTPFieldConfigSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('input-otp'),
	...InputOTPFieldExtensionSchema.shape,
});

export type InputOTPFieldExtension = z.infer<typeof InputOTPFieldExtensionSchema>;
export type InputOTPFieldConfig = z.infer<typeof InputOTPFieldConfigSchema>;

/** The characters each `allowedCharacters` lets into a code, as both widgets filter what is typed or pasted. */
const OTP_CHARACTERS = { numeric: /^[0-9]*$/, alphanumeric: /^[a-zA-Z0-9]*$/ } as const;

/** The value an OTP field writes: the code typed so far, at most `length` characters, each one `allowedCharacters` allows (digits when absent). */
export const inputOTPFieldValue = (config: Pick<InputOTPFieldConfig, 'length' | 'allowedCharacters'>) =>
	z.string().check(z.maxLength(config.length ?? 6), z.regex(OTP_CHARACTERS[config.allowedCharacters ?? 'numeric']));

/**
 * The complete-code rule an OTP field derives from its `length`: `{ $type: 'minLength', id: 'complete-code', value:
 * length }`, with `incompleteMessage` as its `message`. An authored `minLength` at least as long takes its place.
 *
 * @remarks
 * The code is the filled slots joined, so one with a gap is a shorter string and would otherwise pass as complete.
 * A longer code is no partial code but a broken control, which the value declaration refuses. The rule is worded
 * like any other: its issue is `{ type: 'minLength', ruleId: 'complete-code', params: { minLength } }` for the
 * engine's `formatIssue`. `minLength` skips an empty value, so an empty optional code stays valid and `required` still
 * rejects it.
 */
export const completeCodeRule = (config: Pick<InputOTPFieldConfig, 'length' | 'incompleteMessage'>): DerivedRule => {
	const length = config.length ?? 6;
	const rule: MinLengthRule = {
		$type: 'minLength',
		id: 'complete-code',
		value: length,
		...(config.incompleteMessage === undefined ? {} : { message: config.incompleteMessage }),
	};
	return { rule, attribute: 'length', heldBy: (authored) => valueHolds(authored, (value) => value >= length) };
};

/** The contract of the `input-otp` element: what every renderer of it agrees on. */
export const InputOTPElementContract = defineInputContract({
	$type: 'input-otp',
	appearanceAxes: ['size'],
	schema: InputOTPFieldConfigSchema,
	value: inputOTPFieldValue,
	derivedRules: (config) => [completeCodeRule(config)],
	metadata: {
		name: 'OTP Input',
		description: 'One-time password input field with multiple slots',
		category: 'input',
	},
});
