import type { FieldArrayCommands } from './field-array.js';
import { assertFieldPath } from './row-paths.js';
import type { RowEntry } from './state-changes.js';

/** What the row commands of a form read and write. */
export interface RowStore {
	/** The rows the array at `path` has now. */
	readonly rows: (path: string) => RowEntry[];
	/** A row the form did not have, holding `value`. */
	readonly fresh: (value: unknown) => RowEntry;
	/** Gives the array at `path` the `rows`, as one change. */
	readonly commit: (path: string, rows: readonly RowEntry[]) => void;
}

const isRow = (index: number, length: number): boolean => Number.isInteger(index) && index >= 0 && index < length;
const asRows = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);

/** The commands of each array of a form, one set per path. */
export function createFieldArrays(store: RowStore): (path: string) => FieldArrayCommands {
	const fieldArrays = new Map<string, FieldArrayCommands>();
	return (path) => {
		const known = fieldArrays.get(path);
		if (known) return known;
		assertFieldPath(path, 'fieldArray');
		const insert = (index: number, value: unknown): void => {
			const rows = store.rows(path);
			const added = asRows(value);
			if (!Number.isInteger(index) || index < 0 || index > rows.length || added.length === 0) return;
			rows.splice(index, 0, ...added.map(store.fresh));
			store.commit(path, rows);
		};
		const rearrange = (indexes: number[], change: (rows: RowEntry[]) => RowEntry[]): void => {
			const rows = store.rows(path);
			if (!indexes.every((index) => isRow(index, rows.length))) return;
			store.commit(path, change(rows));
		};
		const commands: FieldArrayCommands = {
			append: (value) => insert(store.rows(path).length, value),
			prepend: (value) => insert(0, value),
			insert,
			swap: (indexA, indexB) =>
				rearrange([indexA, indexB], (rows) => {
					[rows[indexA], rows[indexB]] = [rows[indexB], rows[indexA]];
					return rows;
				}),
			move: (indexA, indexB) =>
				rearrange([indexA, indexB], (rows) => {
					rows.splice(indexB, 0, ...rows.splice(indexA, 1));
					return rows;
				}),
			update: (index, value) =>
				rearrange([index], (rows) => {
					rows[index] = store.fresh(value);
					return rows;
				}),
			replace: (values) => store.commit(path, values.map(store.fresh)),
			remove: (index) => {
				const rows = store.rows(path);
				if (index === undefined) return rows.length > 0 ? store.commit(path, []) : undefined;
				const removed = new Set((Array.isArray(index) ? index : [index]).filter((i) => isRow(i, rows.length)));
				if (removed.size > 0)
					store.commit(
						path,
						rows.filter((_, position) => !removed.has(position)),
					);
			},
		};
		fieldArrays.set(path, commands);
		return commands;
	};
}
