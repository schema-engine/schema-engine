import { isPlainObject } from '../lib/is-plain-object.js';
import type { IdTree, RowNode } from './row-ids.js';
import type { FormStateHydration, FormStateSnapshot } from './types.js';
import { createMap, isStructural, join, toInternalRecord, type NullMap } from './value-tree.js';

/** What a client needs of a server's snapshot to start from the same state: its values, row ids and fields taken over, all plain and serializable. */
export const toHydration = ({ values, rowIds, owned }: FormStateSnapshot): FormStateHydration => ({
	values,
	rowIds,
	...(owned && { owned }),
});

/**
 * A hydration of `values`, whose arrays keep the row ids `previous` gives at the same path and index and mint the rest.
 *
 * @remarks For values carried over from another container: a row that stayed in place keeps its identity, and a minted id never repeats one of `previous`.
 */
export function carryHydration(
	values: Readonly<Record<string, unknown>>,
	previous: Readonly<Record<string, readonly string[]>>,
	owned?: readonly string[],
): FormStateHydration {
	const taken = new Set(Object.values(previous).flat());
	let counter = 0;
	const mint = (): string => {
		let id = `row-${++counter}`;
		while (taken.has(id)) id = `row-${++counter}`;
		taken.add(id);
		return id;
	};
	const rowIds: Record<string, readonly string[]> = {};
	const walk = (value: unknown, path: string): void => {
		if (!isStructural(value)) return;
		if (Array.isArray(value)) {
			const before = Object.hasOwn(previous, path) ? previous[path] : [];
			rowIds[path] = value.map((_, index) => before[index] ?? mint());
		}
		for (const key of Object.keys(value)) walk((value as NullMap)[key], join(path, key));
	};
	walk(values, '');
	return { values, rowIds, ...(owned && { owned }) };
}

/**
 * The `owned` an application gives a container or a reset, as a frozen list.
 *
 * @remarks It throws unless the list is an array of strings, as a hydration does for its own.
 */
export function readOwned(owned: unknown): readonly string[] | undefined {
	if (owned === undefined) return undefined;
	if (!Array.isArray(owned) || owned.some((path) => typeof path !== 'string')) {
		throw new Error("`owned` is an array of the paths of the fields with a bound default that stay the user's.");
	}
	return Object.freeze([...(owned as string[])]);
}

/** A hydration as the container holds it: the values, the ids tree they carry, and every id used. */
export interface ReadHydration {
	readonly values: NullMap;
	readonly ids: IdTree | undefined;
	readonly taken: ReadonlySet<string>;
	readonly owned: readonly string[] | undefined;
}

/**
 * The values and row ids of a hydration, checked against each other in one walk of the values.
 *
 * @remarks
 * Every array of the values must have exactly one entry in `rowIds`, with one id for each of its rows and no id
 * used twice in the hydration, and there must be no entry for anything else. Arrays that hold opaque values, such
 * as files, have no row ids and no entry. The ids tree takes each row's id from `rowIds[path][index]` as the walk
 * reaches it.
 */
export function readHydration(hydration: FormStateHydration): ReadHydration {
	const owned = hydration?.owned;
	if (
		!isPlainObject(hydration) ||
		!isPlainObject(hydration.values) ||
		!isPlainObject(hydration.rowIds) ||
		(owned !== undefined && !Array.isArray(owned))
	) {
		throw new Error('A hydration is an object with the values, the rowIds and any `owned` list of a snapshot.');
	}
	const given = hydration.rowIds;
	const taken = new Set<string>();
	const used = new Set<string>();
	const idsOf = (value: unknown, path: string): IdTree | undefined => {
		if (!isStructural(value)) return undefined;
		if (Array.isArray(value)) {
			const ids: unknown = Object.hasOwn(given, path) ? given[path] : undefined;
			if (!Array.isArray(ids)) throw new Error(`The hydration has no row ids for '${path}'.`);
			if (ids.length !== value.length) {
				throw new Error(
					`The hydration has ${ids.length} row ids for '${path}', which has ${value.length} rows.`,
				);
			}
			used.add(path);
			return value.map((row, index): RowNode => {
				const id: unknown = ids[index];
				if (typeof id !== 'string' || id === '' || taken.has(id)) {
					throw new Error(`The hydration has an invalid or repeated row id for '${path}'.`);
				}
				taken.add(id);
				const below = idsOf(row, join(path, String(index)));
				return below === undefined ? { id } : { id, below };
			});
		}
		const children = createMap<IdTree>();
		for (const key of Object.keys(value)) {
			const child = idsOf(value[key], join(path, key));
			if (child !== undefined) children[key] = child;
		}
		return Object.keys(children).length === 0 ? undefined : children;
	};
	const values = toInternalRecord(hydration.values);
	const ids = idsOf(values, '');
	for (const path of Object.keys(given)) {
		if (!used.has(path)) {
			throw new Error(`The hydration has row ids for '${path}', which is not an array in its values.`);
		}
	}
	return { values, ids, taken, owned: owned && Object.freeze([...owned]) };
}
