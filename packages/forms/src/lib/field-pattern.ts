/**
 * Whether a trigger item's `fields` option lets an event on `paths` through.
 *
 * @remarks
 * No `fields` lets every event through. A pattern is a dotted path where `*` stands for one segment, a row index:
 * it matches a path that is the pattern or lies below it, so `contacts` covers `contacts.1.email`, and `contacts.*.email`
 * covers that path but not `contacts`, the array whose rows changed. The option is checked when the form is parsed, so a
 * value that is not a list of patterns matches nothing.
 */
export function matchesFields(fields: unknown, paths: readonly string[]): boolean {
	if (fields === undefined) return true;
	if (!Array.isArray(fields)) return false;
	return fields.some(
		(pattern) =>
			typeof pattern === 'string' &&
			paths.some((path) => {
				const wanted = pattern.split('.');
				const actual = path.split('.');
				return (
					wanted.length <= actual.length &&
					wanted.every((segment, at) => segment === '*' || segment === actual[at])
				);
			}),
	);
}
