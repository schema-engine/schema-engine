export function isEmpty(value: unknown): boolean {
	return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

/**
 * Whether the `required` rule finds no answer.
 *
 * @remarks Whitespace-only text counts as empty here, and so does `false`: a required boolean must be `true`, as a
 * native required checkbox is `valueMissing` until it is ticked. Both hold only for `required` and the format rules
 * it lets skip: the `is_empty` constraint operator and relations keep {@link isEmpty}, so `false` is a value there,
 * and the submitted value is never trimmed.
 */
export const isBlank = (value: unknown): boolean =>
	isEmpty(value) || value === false || (typeof value === 'string' && value.trim() === '');
