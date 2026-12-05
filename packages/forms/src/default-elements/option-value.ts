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
 * A disabled option is refused wherever it comes from, the initial values included, as a native `<select>` does not
 * submit a disabled option either. With every option disabled no value passes, and the JSON Schema is `{ not: {} }`.
 */
export const optionValue = (options: readonly ValueOption[]) =>
	z.literal(options.flatMap((option) => (option.disabled ? [] : [option.value])));
