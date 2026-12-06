const RESERVED_PATH_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

/** The prefix the engine keeps for its own path segments, such as the form's own error key. */
export const ENGINE_KEY_PREFIX = '__';

/**
 * Whether a path segment is reserved: one that would reach an object's prototype, or one the engine keeps for itself.
 *
 * @remarks Every segment that starts with `__` is reserved, so a field can never collide with a key the engine adds, such as the form's own error key.
 */
export function isReservedPathKey(key: string): boolean {
	return RESERVED_PATH_KEYS.has(key) || key.startsWith(ENGINE_KEY_PREFIX);
}

/**
 * Whether a segment of a field name is reserved: a reserved path segment, `$`, or all digits.
 *
 * @remarks
 * `$` anchors a field reference at the form root (`$.country`, see `resolveFieldRef`), so a field named `$` would make
 * the anchor ambiguous. An all-digit segment is a row index in a path (`contacts.0.email`), so a field named `line.0`
 * would be read as row `0` of an array `line` and no write could reach it. Only names are refused: a value may hold
 * such a key, since no reference reads into a value.
 */
export function isReservedNameSegment(segment: string): boolean {
	return segment === '$' || isRowIndexSegment(segment) || isReservedPathKey(segment);
}

/** Whether a path segment is all digits, so a path reads it as a row index (`contacts.0.email`). */
export function isRowIndexSegment(segment: string): boolean {
	return /^\d+$/.test(segment);
}

/** @throws {Error} When `key` is a reserved path segment. */
export function assertWritablePathKey(key: string): void {
	if (isReservedPathKey(key)) {
		throw new Error(`Rejected path segment '${key}'`);
	}
}

/**
 * Sets `key` on `target` as an own data property, as `JSON.parse` and `Object.fromEntries` do.
 *
 * @remarks
 * Assignment runs the `__proto__` setter, so copying an own `__proto__` key of parsed JSON by assignment would make its
 * value the copy's prototype rather than a key of it.
 */
export function defineOwnValue(target: object, key: string, value: unknown): void {
	Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}
