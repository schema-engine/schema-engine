import { frozenCopy } from '../lib/frozen-copy.js';
import type { SubmissionShape } from '../lib/submission-shape.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { arrayIn, readAt, type NativeFact, type ServerEntry, type State } from './container-state.js';
import { sameParams } from './issues.js';
import { idsAt, replaceIdsAt, syncIds, type RowNode } from './row-ids.js';
import {
	clearAround,
	clearAt,
	clearSelfAt,
	conformAt,
	entries,
	reorderAt,
	selfAt,
	setSelfAt,
	stable,
	type Tree,
} from './state-tree.js';
import type { NativeValidity } from './types.js';
import { reconcile, setIn, toInternal, type NullMap } from './value-tree.js';

/** What a write changes in a state: its values, and what every state tree holds of them. */
export type Change = Partial<State> & Pick<State, 'values'>;

/** A row while an operation rebuilds an array: where it was, and what it is now. */
export interface RowEntry {
	readonly from?: number;
	readonly value: unknown;
	readonly node: RowNode;
}

/** The order an operation put the rows of an array in: the row now at index `i` was at `order[i]`, or is new. */
export type RowOrder = ReadonlyArray<number | undefined>;

export const rowOrder = (rows: readonly RowEntry[]): RowOrder => rows.map((row) => row.from);

/** A row the form did not have, with new ids. */
export function freshRow(value: unknown, mintId: () => string): RowEntry {
	const internal = toInternal(value);
	return { value: internal, node: { id: mintId(), below: syncIds(undefined, internal, mintId) } };
}

/** The array at `path` as rows with their ids, minting an id for a row that has none. */
export function rowsAt(from: State, path: string, mintId: () => string): RowEntry[] {
	const value = readAt(from.values, path);
	const rows = Array.isArray(value) ? value : [];
	const nodes = idsAt(from.ids, path);
	return rows.map((row, index) => ({
		from: index,
		value: row,
		node: (Array.isArray(nodes) ? (nodes as readonly RowNode[])[index] : undefined) ?? {
			id: mintId(),
			below: syncIds(undefined, row, mintId),
		},
	}));
}

/** What a host set no longer describes the value at `path`, or the paths around it, once it changed. */
function dropHostErrors(server: Tree<ServerEntry>, path: string, includeBelow: boolean): Tree<ServerEntry> {
	const around = clearAround(server, path);
	return includeBelow ? clearAt(around, path) : clearSelfAt(around, path);
}

/** Every tree of field state but the server's, each moved by the same `move` as the values it is about. */
const fieldTrees = (from: State, move: <T>(tree: Tree<T>) => Tree<T>) => ({
	validation: move(from.validation),
	native: stable(from.native, move(from.native)),
	touched: move(from.touched),
	failed: move(from.failed),
	validated: move(from.validated),
	validating: move(from.validating),
});

/** What replacing the branch at `path` of `from` changes, or `undefined` when it already holds the value. */
export function branchChange(from: State, path: string, value: unknown, mintId: () => string): Change | undefined {
	const branch = reconcile(readAt(from.values, path), toInternal(value));
	const values = setIn(from.values, path, branch);
	if (values === from.values) return undefined;
	const root = path.split('.')[0];
	return {
		values,
		ids: replaceIdsAt(from.ids, root, syncIds(idsAt(from.ids, root), readAt(values, root), mintId)),
		server: dropHostErrors(from.server, path, true),
		...fieldTrees(from, (tree) => conformAt(tree, path, branch)),
	};
}

/**
 * What giving the list at `path` of `from` the `rows` changes: one splice, applied to the values and to every state tree.
 *
 * @remarks
 * Each state tree has one element per row, so a row's errors, native facts, touched marks, checks and
 * pending marks are carried by moving the element; a row the operation adds has none.
 */
export function rowsChange(from: State, path: string, rows: readonly RowEntry[], mintId: () => string): Change {
	const order = rowOrder(rows);
	const values = setIn(
		from.values,
		path,
		reconcile(
			readAt(from.values, path),
			rows.map((row) => row.value),
		),
	);
	const root = path.split('.')[0];
	const placed = replaceIdsAt(
		from.ids,
		path,
		rows.map((row) => row.node),
	);
	return {
		values,
		ids: replaceIdsAt(placed, root, syncIds(idsAt(placed, root), readAt(values, root), mintId)),
		server: reorderAt(dropHostErrors(from.server, path, false), path, order),
		...fieldTrees(from, (tree) => reorderAt(tree, path, order)),
	};
}

/** Whether `shape`, what the config's fields declare, makes `path` a list, whose array a write gives it as new rows. */
export function isListPath(shape: SubmissionShape, path: string): boolean {
	let current: SubmissionShape | undefined = shape;
	for (const segment of path.split('.')) {
		if (current?.kind === 'array') current = current.row;
		else if (current?.kind === 'object' && Object.hasOwn(current.fields, segment))
			current = current.fields[segment];
		else return false;
	}
	return current?.kind === 'array';
}

/** The fact for `validity` and the value it describes, `previous` when it says the same. */
function factOf(previous: NativeFact | undefined, validity: NativeValidity, value: unknown): NativeFact {
	if (
		previous &&
		Object.is(previous.value, value) &&
		previous.validity.type === validity.type &&
		previous.validity.message === validity.message &&
		sameParams(previous.validity.params, validity.params)
	) {
		return previous;
	}
	return Object.freeze({
		validity: Object.freeze({
			type: validity.type,
			...(validity.params === undefined ? {} : { params: frozenCopy(validity.params) }),
			...(validity.message === undefined ? {} : { message: validity.message }),
		}),
		value,
	});
}

/** The facts with `reported` recorded for `path`: `null` withdraws, a fact is kept with the value it describes. */
export function withFact(
	tree: Tree<NativeFact>,
	path: string,
	reported: NativeValidity | null,
	values: NullMap,
): Tree<NativeFact> {
	if (reported === null) return stable(tree, clearSelfAt(tree, path));
	const known = selfAt(tree, path);
	const fact = factOf(known, reported, readAt(values, path));
	return fact === known ? tree : setSelfAt(tree, path, fact, arrayIn(values));
}

/** The native facts with the ones that describe a value that is gone removed. */
export function pruneNative(tree: Tree<NativeFact>, values: NullMap): Tree<NativeFact> {
	return stable(
		tree,
		entries(tree).reduce(
			(kept, [path, fact]) => (Object.is(readAt(values, path), fact.value) ? kept : clearSelfAt(kept, path)),
			tree,
		),
	);
}

/** The server errors without those whose path's rules read a value other than the one they were applied against. */
export function pruneServer(current: State): Tree<ServerEntry> {
	return stable(
		current.server,
		entries(current.server).reduce(
			(kept, [path, entry]) =>
				entry.dependencies.every(({ reference, value }) =>
					Object.is(readAt(current.values, resolveFieldRef(reference, path)), value),
				)
					? kept
					: clearSelfAt(kept, path),
			current.server,
		),
	);
}
