import { isPlainObject } from './is-plain-object.js';

type Path = readonly PropertyKey[];

/** `value` without what each of `paths` ends at, all starting at `value`: a key of an object goes, a row keeps its place. */
export function omitAt(value: unknown, paths: readonly Path[]): unknown {
	const below = new Map<string, Path[]>();
	for (const [head, ...rest] of paths) {
		const key = String(head);
		below.set(key, [...(below.get(key) ?? []), rest]);
	}
	if (Array.isArray(value)) {
		return value.map((row, index) => {
			const inside = below.get(String(index));
			if (!inside) return row;
			return inside.some((path) => path.length === 0) ? undefined : omitAt(row, inside);
		});
	}
	if (!isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).flatMap(([key, entry]) => {
			const inside = below.get(key);
			if (!inside) return [[key, entry]];
			if (inside.some((path) => path.length === 0)) return [];
			return [[key, omitAt(entry, inside)]];
		}),
	);
}

/**
 * Copies `value` without what `paths` end at, each a list of keys and row indexes from the root.
 *
 * @remarks
 * A path that ends at a key of an object removes the key. One that ends at a row of a list leaves the row in its place
 * with no value (`undefined`), so the rows after it keep their indexes. Only the plain objects and arrays on a path are copied;
 * every other value is reused. A path that names nothing is ignored, and an empty path removes everything.
 */
export function omitPaths(value: Readonly<Record<string, unknown>>, paths: readonly Path[]): Record<string, unknown> {
	return paths.some((path) => path.length === 0) ? {} : (omitAt(value, paths) as Record<string, unknown>);
}
