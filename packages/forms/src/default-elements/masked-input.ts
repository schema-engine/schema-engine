import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';
import { maskDefinitionProblem, maskPatternProblem } from './mask-pattern.js';

export const MaskedInputFieldExtensionSchema = z.object({
	mask: z
		.string()
		.check(
			z.describe(
				'Pattern: 0 is a digit, a a letter, * any character, a key of definitions its own slot; {text} is fixed text that is part of the unmasked value, [...] an optional section, \\ escapes the next character, e.g. "aa00 0000 0000 000000"',
			),
		),
	unmask: z.optional(z.boolean()),
	definitions: z.optional(z.record(z.string(), z.string())),
	autoComplete: z.optional(z.string()),
	autoFocus: z.optional(z.boolean()),
	inputMode: z.optional(z.enum(['none', 'text', 'decimal', 'numeric', 'tel', 'search', 'email', 'url'])),
});

/**
 * The masked-input config.
 *
 * @remarks
 * `mask` is accepted only inside the shared pattern grammar (see `maskPatternProblem`), so a renderer built on IMask
 * and one built on Radiant UI's masking read every accepted pattern alike. The schema is not strict: a document that
 * still sets the removed `lazy`, `overwrite` or `placeholderChar` parses, and the key is ignored.
 */
export const MaskedInputFieldSchema = z
	.extend(BaseFieldSchema, {
		$type: z.literal('masked-input'),
		...MaskedInputFieldExtensionSchema.shape,
	})
	.check(
		z.superRefine((config, ctx) => {
			const definitions = config.definitions ?? {};
			const problem = maskPatternProblem(config.mask, Object.keys(definitions));
			if (problem) {
				ctx.addIssue({ code: 'custom', input: config.mask, path: ['mask'], message: `mask ${problem}` });
			}
			for (const [key, source] of Object.entries(definitions)) {
				const definitionProblem = maskDefinitionProblem(key, source);
				if (definitionProblem) {
					ctx.addIssue({
						code: 'custom',
						input: source,
						path: ['definitions', key],
						message: definitionProblem,
					});
				}
			}
		}),
	);

export type MaskedInputFieldConfig = z.infer<typeof MaskedInputFieldSchema>;

export const maskedInputFieldExample: MaskedInputFieldConfig = {
	$type: 'masked-input',
	name: 'iban',
	label: 'Bank account (IBAN)',
	description: 'International bank account number',
	mask: 'aa00 0000 0000 000000',
	placeholder: 'ES12 4311 2144 214423',
	inputMode: 'text',
};

/**
 * The value a masked field writes: text, the masked display or, with `unmask`, the unmasked text.
 */
export const maskedInputFieldValue = (_config?: Pick<MaskedInputFieldConfig, 'unmask'>): z.ZodMiniType<string> =>
	z.string();

/** The contract of the `masked-input` element: what every renderer of it agrees on. */
export const MaskedInputElementContract = defineInputContract({
	$type: 'masked-input',
	appearanceAxes: ['size'],
	schema: MaskedInputFieldSchema,
	value: maskedInputFieldValue,
	metadata: {
		name: 'Masked Input',
		description: 'Text input formatted by a pattern, for values like IBAN, cards and dates',
		category: 'input',
	},
});
