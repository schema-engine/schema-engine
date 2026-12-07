import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { refinementParams } from '../lib/validate-form/issues.js';
import { fitsMask, maskDefinitionProblem, maskPatternProblem } from './mask-pattern.js';

export const MaskedInputFieldExtensionSchema = z.object({
	mask: z
		.string()
		.check(
			z.describe(
				'Fixed-width pattern: 0 is a digit, a a letter, * any character, a key of definitions its own slot; any other character is a separator that is not part of the unmasked value, and \\ escapes the next character, e.g. "0000 0000 0000 0000"',
			),
		),
	unmask: z.optional(z.boolean()),
	definitions: z.optional(z.record(z.string(), z.string())),
	autoComplete: z.optional(z.string()),
	autoFocus: z.optional(z.boolean()),
	inputMode: z.optional(z.enum(['none', 'text', 'decimal', 'numeric', 'tel', 'search', 'email', 'url'])),
});

/**
 * The masked-input config, without the check of its `mask` and `definitions` ({@link maskedInputConfigCheck}).
 *
 * @remarks
 * `mask` is a fixed-width pattern (see `maskPatternProblem`): slots and plain separators only, so every renderer
 * reads an accepted pattern alike. For a phone number use `phone-input`; for a value of varying length, such as an
 * IBAN, use `input` with validation. The schema is a plain object so that `z.extend` takes it, a new `$type`
 * included, which Zod refuses for an object that carries a check: {@link MaskedInputElementContract} applies the
 * check, and an extension applies it again with `.check(maskedInputConfigCheck)`.
 */
export const MaskedInputFieldSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('masked-input'),
	...MaskedInputFieldExtensionSchema.shape,
});

export type MaskedInputFieldConfig = z.infer<typeof MaskedInputFieldSchema>;

/**
 * Checks a masked-input config's `mask` against the fixed-width grammar (`forms/mask-pattern`, on `mask`) and each
 * `definitions` entry (`forms/mask-definition`, on its key).
 *
 * @remarks
 * It checks the whole config rather than one key, as the slots of a mask depend on `definitions`.
 */
export const maskedInputConfigCheck = z.superRefine<Pick<MaskedInputFieldConfig, 'mask' | 'definitions'>>(
	(config, ctx) => {
		const definitions = config.definitions ?? {};
		const problem = maskPatternProblem(config.mask, definitions);
		if (problem) {
			const { message, ...reason } = problem;
			ctx.addIssue({
				code: 'custom',
				input: config.mask,
				path: ['mask'],
				message: `mask ${message}`,
				params: refinementParams('forms/mask-pattern', { ...reason, mask: config.mask }),
			});
		}
		for (const [key, source] of Object.entries(definitions)) {
			const definitionProblem = maskDefinitionProblem(key, source);
			if (definitionProblem) {
				ctx.addIssue({
					code: 'custom',
					input: source,
					path: ['definitions', key],
					message: definitionProblem.message,
					params: refinementParams('forms/mask-definition', { key, reason: definitionProblem.reason }),
				});
			}
		}
	},
);

export const maskedInputFieldExample: MaskedInputFieldConfig = {
	$type: 'masked-input',
	name: 'cardNumber',
	label: 'Card number',
	description: 'The 16 digits on the front of the card',
	mask: '0000 0000 0000 0000',
	placeholder: '4242 4242 4242 4242',
	inputMode: 'numeric',
};

/**
 * The value a masked field writes: text, the masked display or, with `unmask`, the slot characters without the
 * separators, complete for its `mask` ({@link fitsMask}).
 *
 * @remarks
 * A value that leaves a slot empty, or does not fit the mask, is refused with the issue `{ message, params: { mask } }`,
 * so the same schema refuses it on the field and in the submission schema a server parses with. The field's
 * `valueMismatch` keeps only `params`: the English `message` is for a server's log, and the form's formatter words the
 * field's issue.
 */
export const maskedInputFieldValue = (
	config: Pick<MaskedInputFieldConfig, 'mask' | 'definitions' | 'unmask'>,
): z.ZodMiniType<string> =>
	z.string().check(
		z.superRefine((value, ctx) => {
			if (fitsMask(value, config)) return;
			ctx.addIssue({
				code: 'custom',
				input: value,
				message: `Enter the whole value, in the format ${config.mask}`,
				params: { mask: config.mask },
			});
		}),
	);

/** The contract of the `masked-input` element: what every renderer of it agrees on. */
export const MaskedInputElementContract = defineInputContract({
	$type: 'masked-input',
	appearanceAxes: ['size'],
	schema: MaskedInputFieldSchema.check(maskedInputConfigCheck),
	value: maskedInputFieldValue,
	metadata: {
		name: 'Masked Input',
		description:
			'Text input formatted by a fixed-width pattern, for codes such as card numbers, card expiry and postcodes',
		category: 'input',
	},
});
