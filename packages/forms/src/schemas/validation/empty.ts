export function isEmpty(value: unknown): boolean {
	return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

/**
 * Whether the `required` rule finds no answer.
 *
 * @remarks Whitespace-only text counts as empty here, and only for `required` and the format rules it lets
 * skip: the `is_empty` constraint operator and relations keep {@link isEmpty}, and the submitted value is
 * never trimmed.
 */
export const isBlank = (value: unknown): boolean =>
	isEmpty(value) || (typeof value === 'string' && value.trim() === '');
