/** The name `hoistRepeatedSubschemas` gives a definition: a hint, then the hash of its content. */
const HOISTED_NAME = /^#\/(?:\$defs|definitions)\/([a-z0-9-]+-[0-9a-z]{8}(?:-\d+)?)$/;

/**
 * The exported document as written before its repeated subschemas were defined once: every reference to such a
 * definition replaced by the definition, and those definitions removed. The definitions the export names (an
 * element's, a shared one such as `grid-item`) stay, so a test can read the document by its paths as before.
 */
export function inlineHoisted<T>(document: T): T {
	const root = document as Record<string, unknown>;
	const keyword = root.$defs === undefined ? 'definitions' : '$defs';
	const definitions = { ...(root[keyword] as Record<string, unknown> | undefined) };
	const walk = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(walk);
		if (value === null || typeof value !== 'object') return value;
		const node = value as Record<string, unknown>;
		const name = typeof node.$ref === 'string' ? HOISTED_NAME.exec(node.$ref)?.[1] : undefined;
		if (name !== undefined && name in definitions && Object.keys(node).length === 1) {
			return walk(definitions[name]);
		}
		return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, walk(child)]));
	};
	const inlined = walk(root) as Record<string, unknown>;
	const kept = Object.fromEntries(
		Object.entries((inlined[keyword] ?? {}) as Record<string, unknown>).filter(
			([name]) => !HOISTED_NAME.test(`#/${keyword}/${name}`),
		),
	);
	return (Object.keys(kept).length > 0 ? { ...inlined, [keyword]: kept } : inlined) as T;
}
