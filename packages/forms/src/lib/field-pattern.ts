/**
 * Whether a trigger item's `fields` option lets an event on `paths` through.
 *
 * @remarks
 * No `fields` lets every event through. A pattern is a dotted path where `*` stands for one segment, a row index. A path
 * matches when it and the pattern agree segment by segment over the shorter of the two, so the path may lie below the
 * pattern (`contacts` covers `contacts.1.email`) or above it: `contacts.*.email` matches `contacts.1.email`, and also
 * `contacts` and `contacts.1`, which hold that field, so a row added or a composite committed whole reaches the entry,
 * and `address.city` matches a commit of `address`. The option is checked when the form is parsed, so a value that is
 * not a list of patterns matches nothing.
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
				const shared = Math.min(wanted.length, actual.length);
				return wanted.slice(0, shared).every((segment, at) => segment === '*' || segment === actual[at]);
			}),
	);
}
