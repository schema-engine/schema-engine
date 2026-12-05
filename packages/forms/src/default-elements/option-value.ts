import * as z from 'zod/mini';

/** What the value of a choice field reads of an option. */
interface ValueOption {
	readonly value: string | number;
	readonly disabled?: boolean;
}

/**
 * The value of one chosen option: the value of an option that is not `disabled`, as the option declares it.
 *
 * @remarks
 * It is the value declaration of `select`, `combobox` and `radio`, for a custom choice element to reuse. The value
 * is the option's own `value`, and a number stays a number, so a control whose keys are text, such as a radio group's
 * value, maps a key back to the option it names before writing it. A disabled option is refused wherever it comes
 * from, the initial values included, as a native `<select>` does not submit a disabled option either. With every
 * option disabled no value passes, and the JSON Schema is `{ not: {} }`.
 */
export const optionValue = (options: readonly ValueOption[]) =>
	z.literal(options.flatMap((option) => (option.disabled ? [] : [option.value])));

/**
 * The value of several chosen options: a list of {@link optionValue} in which no option repeats.
 *
 * @remarks
 * It is the value declaration of `checkbox-group`, and of `select` and `combobox` with `multiple`. A repeat is an
 * issue at the list. The JSON Schema says `uniqueItems: true` through `z.meta`, as Zod writes no keyword for a
 * refinement.
 */
export const optionList = (options: readonly ValueOption[]) =>
	z.array(optionValue(options)).check(
		z.refine((list) => new Set(list).size === list.length, 'An option can be chosen only once'),
		z.meta({ uniqueItems: true }),
	);
