import { isReservedPathKey } from '../lib/reserved-path-keys.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import { readAt } from './container-state.js';
import { FormPathError } from './path-error.js';
import { FORM_ROOT, type FormValueRefusal } from './types.js';
import { isStructural, reservedKeyPaths, type NullMap } from './value-tree.js';

export const internalPath = (path: string): string => (path === FORM_ROOT ? '' : path);
export const publicPath = (path: string): string => (path === '' ? FORM_ROOT : path);

/**
 * The row a path names that its array does not have, if any.
 *
 * @remarks An index segment below a value that is not an array or an object (absent, or a primitive) names a row of an array with no rows; a name below an absent object does not.
 */
export function missingRow(
	path: string,
	values: NullMap,
): { readonly segment: string; readonly above: string; readonly length: number } | undefined {
	const segments = internalPath(path).split('.').filter(Boolean);
	for (const [depth, segment] of segments.entries()) {
		const above = segments.slice(0, depth).join('.');
		const value = depth === 0 ? values : readAt(values, above);
		const isIndex =
			String(Number(segment)) === segment && Number.isInteger(Number(segment)) && Number(segment) >= 0;
		if (Array.isArray(value) && !(isIndex && Number(segment) < value.length)) {
			return { segment, above, length: value.length };
		}
		if (/^\d+$/.test(segment) && !Array.isArray(value) && !isStructural(value)) {
			return { segment, above, length: 0 };
		}
	}
	return undefined;
}

/** Where the row `path` is in went when an operation on `array` put its rows in `order`, or none when the operation removed it. */
export function movedPath(path: string, array: string, order: ReadonlyArray<number | undefined>): string | undefined {
	if (!path.startsWith(`${array}.`)) return path;
	const [row = '', ...rest] = path.slice(array.length + 1).split('.');
	const moved = order.indexOf(Number(row));
	return moved === -1 ? undefined : [array, moved, ...rest].join('.');
}

/**
 * Rejects a path whose segment the engine reserves, as no field can be named that.
 *
 * @throws {FormPathError} With the reason `'reserved-segment'`.
 */
export function assertFieldPath(path: string, command: string): void {
	const reserved = path.split('.').find(isReservedPathKey);
	if (reserved !== undefined) {
		throw new FormPathError(
			path,
			'reserved-segment',
			`${command}: '${path}' has the reserved segment '${reserved}'; a segment cannot start with '__' or be constructor, prototype or __proto__.`,
		);
	}
}

/**
 * Rejects a path that names a row its array does not have; a path below an absent object is allowed.
 *
 * @param hint - Added to the message, to say how rows are made.
 *
 * @throws {FormPathError} With the reason `'missing-row'`.
 */
export function assertRowsExist(command: string, path: string, values: NullMap, hint = ''): void {
	const missing = missingRow(path, values);
	if (missing) {
		throw new FormPathError(
			path,
			'missing-row',
			`${command}: '${path}' names row '${missing.segment}' of '${missing.above}', which has ${missing.length} rows${hint}.`,
		);
	}
}

/**
 * Rejects a path `setValue`, `write`, `blur` or `focus` may not write.
 *
 * @remarks A path must name rows its arrays have: rows are made with `fieldArray`, so a write cannot leave holes or rows without an id.
 */
export function assertWritable(command: 'setValue' | 'write' | 'blur' | 'focus', path: string, values: NullMap): void {
	assertFieldPath(path, command);
	assertRowsExist(command, path, values, '; add rows with fieldArray');
}

/**
 * The keys of a whole tree that a write drops, each with a reserved segment.
 *
 * @throws {TypeError} When `values` is not a plain record, before anything is written.
 */
export function refusedOnWrite(command: string, values: unknown): FormValueRefusal[] {
	if (!isPlainObject(values)) throw new TypeError(`${command}: the values must be a plain record.`);
	return reservedKeyPaths(values).map((path) => ({ path, reason: 'reserved-segment' }));
}
