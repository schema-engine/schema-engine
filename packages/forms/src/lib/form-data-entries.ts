/**
 * The `FormData` entries a submission's values travel as: the form's one wire format, used by the `submit` action
 * and by the Forms Radiant native post.
 *
 * @remarks
 * The entries are the ones the form's controls would send in a native post, so a server reads both the same way.
 * Nested values use dotted names (`address.street`), and an array of records indexed ones (`contacts.0.email`), as
 * the rows of an array render. An array of plain values repeats its name, as a multiple select or a group of
 * checkboxes does, and an array of files is one entry for each file. A boolean follows the native checkbox: `true`
 * sends `'on'` and `false` sends nothing. A `Date` sends its ISO text, and every other plain value its text.
 *
 * `null`, `undefined`, an empty array and an empty object send nothing, since `FormData` cannot carry them, so a
 * cleared value of that kind arrives as a missing name, like an untouched one (an empty string is still sent). A
 * server that must tell the two apart needs a JSON body, sent from `onSubmit` or an action of its own.
 */
export function formDataEntries(values: Readonly<Record<string, unknown>>): Array<[string, string | Blob]> {
	const entries: Array<[string, string | Blob]> = [];
	const add = (name: string, value: unknown): void => {
		if (value === null || value === undefined) return;
		if (value instanceof Blob) {
			entries.push([name, value]);
		} else if (value instanceof Date) {
			entries.push([name, value.toISOString()]);
		} else if (Array.isArray(value)) {
			value.forEach((item: unknown, index) => {
				const isPlain =
					item === null || typeof item !== 'object' || item instanceof Blob || item instanceof Date;
				add(isPlain ? name : `${name}.${index}`, item);
			});
		} else if (typeof value === 'object') {
			for (const [key, child] of Object.entries(value)) add(`${name}.${key}`, child);
		} else if (typeof value === 'string') {
			entries.push([name, value]);
		} else if (typeof value === 'boolean') {
			if (value) entries.push([name, 'on']);
		} else if (typeof value === 'number' || typeof value === 'bigint') {
			entries.push([name, String(value)]);
		}
	};
	for (const [key, value] of Object.entries(values)) add(key, value);
	return entries;
}
