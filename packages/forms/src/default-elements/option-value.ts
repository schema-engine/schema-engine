import * as z from 'zod/mini';
import { setChoiceListCeiling } from '../lib/choice-list-ceiling.js';
import { refinementParams } from '../lib/validate-form/issues.js';
import { withBoundFallback, type BoundFallback } from '../types/bound-fallback.js';

/**
 * One option of a choice element: `select`, `radio`, `checkbox-group`, `combobox`, and a custom choice element.
 *
 * @remarks
 * An empty `value` (`''`) is the issue `forms/empty-option-value` at the `value`: a control keys an option by its value
 * as text, and an empty key reads as no choice, so the option could never show as chosen. The JSON Schema says
 * `minLength: 1` on the text value through `z.meta`, as Zod writes no keyword for a refinement.
 *
 * `description` is extra text about the option, read after its `label`. A renderer that shows it links it to the
 * option with `aria-describedby`, so it is the option's accessible description and not part of its name. The value
 * reads only `value` and `disabled` ({@link optionValue}).
 */
export const ChoiceOptionSchema = z.strictObject({
	value: z.union([
		z.string().check(
			z.superRefine((value, ctx) => {
				if (value !== '') return;
				ctx.addIssue({
					code: 'custom',
					input: value,
					message: 'An option value cannot be empty.',
					params: refinementParams('forms/empty-option-value', {}),
				});
			}),
			z.meta({ minLength: 1 }),
		),
		z.number(),
	]),
	label: z.string(),
	disabled: z.optional(z.boolean()),
	description: z.optional(z.string()).check(z.describe('Extra text about the option, read after its label')),
});

export type ChoiceOption = z.infer<typeof ChoiceOptionSchema>;

/**
 * The `options` of a choice element: a list of `optionSchema` in which no two options have the same value.
 *
 * @remarks
 * Values are compared as text, as a control keys them, so `1` and `'1'` collide. A repeat is the issue
 * `forms/duplicate-option-value` at the `value` of the later option, with that `value`. JSON Schema has no keyword
 * for it.
 *
 * A custom choice element whose options take another key builds its option with
 * `z.extend(ChoiceOptionSchema, { image: z.string() })` and passes it here: the extended option stays strict and keeps
 * the `forms/empty-option-value` check, which lives on its `value`.
 */
export const choiceOptions = <Option extends z.ZodMiniType<{ readonly value: string | number }>>(
	optionSchema: Option,
) =>
	z.array(optionSchema).check(
		z.superRefine((options, ctx) => {
			const seen = new Set<string>();
			options.forEach((option, index) => {
				const key = String(option.value);
				if (!seen.has(key)) {
					seen.add(key);
					return;
				}
				ctx.addIssue({
					code: 'custom',
					input: option.value,
					path: [index, 'value'],
					message: `Option value '${key}' is already the value of an earlier option.`,
					params: refinementParams('forms/duplicate-option-value', { value: option.value }),
				});
			});
		}),
	);

/** The `options` of the built-in choice elements: {@link choiceOptions} of {@link ChoiceOptionSchema}. */
export const ChoiceOptionsSchema = choiceOptions(ChoiceOptionSchema);

/**
 * The `options` key of a built-in choice element: a document writes a list or a reference to a derivation, and a bound
 * list reads `[]` until its derivation has a result.
 *
 * @param description - What the JSON Schema says of the key
 */
export const choiceOptionsKey = (description: string): BoundFallback<typeof ChoiceOptionsSchema> =>
	withBoundFallback(ChoiceOptionsSchema.check(z.describe(description)), []);

/** What the value of a choice field reads of an option. */
interface ValueOption {
	readonly value: string | number;
	readonly disabled?: boolean;
}

/**
 * The value of one chosen option: the value of an option that is not `disabled`, as the option declares it.
 *
 * @param options - The options of the field, or `undefined` where they cannot be known
 *
 * @remarks
 * It is the value declaration of `select`, `combobox` and `radio`, for a custom choice element to reuse. The value
 * is the option's own `value`, and a number stays a number, so a control whose keys are text, such as a radio group's
 * value, maps a key back to the option it names before writing it. A disabled option is refused wherever it comes
 * from, the initial values included, as a native `<select>` does not submit a disabled option either. With every
 * option disabled no value passes, and the JSON Schema is `{ not: {} }`.
 *
 * `undefined` is a list that is bound to a derivation and has no result to read, as in the submission schema of the
 * server: membership is unknown, so only the type is checked (text or a number) and the JSON Schema lists no `enum`.
 *
 * The known list's signature is written twice: the first one is matched by a call, and the last one is what
 * `ReturnType` and `Parameters` read.
 */
export function optionValue(options: readonly ValueOption[]): z.ZodMiniLiteral<string | number>;
export function optionValue(options: readonly ValueOption[] | undefined): z.ZodMiniType<string | number>;
export function optionValue(options: readonly ValueOption[]): z.ZodMiniLiteral<string | number>;
export function optionValue(options: readonly ValueOption[] | undefined): z.ZodMiniType<string | number> {
	return options
		? z.literal(options.flatMap((option) => (option.disabled ? [] : [option.value])))
		: z.union([z.string(), z.number()]);
}

/**
 * The value of several chosen options: a list of {@link optionValue} in which no option repeats.
 *
 * @param options - The options of the field, or `undefined` where they cannot be known
 *
 * @remarks
 * It is the value declaration of `checkbox-group`, and of `select` and `combobox` with `multiple`. A repeat is an
 * issue at the list. The JSON Schema says `uniqueItems: true` through `z.meta`, as Zod writes no keyword for a
 * refinement.
 */
export function optionList(options: readonly ValueOption[]): z.ZodMiniArray<z.ZodMiniLiteral<string | number>>;
export function optionList(options: readonly ValueOption[] | undefined): z.ZodMiniArray<z.ZodMiniType<string | number>>;
export function optionList(options: readonly ValueOption[]): z.ZodMiniArray<z.ZodMiniLiteral<string | number>>;
export function optionList(options: readonly ValueOption[] | undefined) {
	const list = z.array(optionValue(options)).check(
		z.refine((list) => new Set(list).size === list.length, 'An option can be chosen only once'),
		z.meta({ uniqueItems: true }),
	);
	if (options) setChoiceListCeiling(list, options.filter((option) => !option.disabled).length);
	return list;
}
