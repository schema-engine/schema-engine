import { isPlainObject } from './is-plain-object.js';
import { assertWritablePathKey, isReservedPathKey } from './reserved-path-keys.js';
/**
 * Nested value-tree helpers shared by React and Radiant adapters.
 * Field *names* are composed in {@link ./field-scope.ts}; this module reads and writes values.
 */

/** An all-digit path segment is a row index: no field name has one. */
const isRowIndex = (segment: string | undefined): boolean => segment !== undefined && /^\d+$/.test(segment);

function createValueObject(): Record<string, unknown> {
	return Object.create(null) as Record<string, unknown>;
}

export function getValueAtPath<TValue = unknown>(input: unknown, path: string): TValue | undefined {
	if (!path) {
		return input as TValue;
	}

	return path.split('.').reduce<unknown>((current, segment) => {
		if (current === null || current === undefined || isReservedPathKey(segment)) {
			return undefined;
		}

		return Object.hasOwn(current as object, segment) ? (current as Record<string, unknown>)[segment] : undefined;
	}, input) as TValue | undefined;
}

/**
 * Materialize a dotted path into an object or array-backed structure.
 * Intermediate containers are created on demand using the next path segment to
 * decide whether the shape should be an object or an array.
 */
export function setValueAtPath(target: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
	if (!path) {
		return target;
	}

	const segments = path.split('.');
	let current: Record<string, unknown> = target;

	for (let index = 0; index < segments.length; index += 1) {
		const segment = segments[index];
		assertWritablePathKey(segment);
		const isLeaf = index === segments.length - 1;

		if (isLeaf) {
			current[segment] = value;
			break;
		}

		const nextSegment = segments[index + 1];
		const nextIsIndex = isRowIndex(nextSegment);
		const existing = current[segment];

		if (Array.isArray(existing)) {
			current = existing as unknown as Record<string, unknown>;
			continue;
		}

		if (existing && typeof existing === 'object') {
			current = existing as Record<string, unknown>;
			continue;
		}

		const container: Record<string, unknown> | unknown[] = nextIsIndex ? [] : createValueObject();
		current[segment] = container;
		current = container as Record<string, unknown>;
	}

	return target;
}

/**
 * A copy of `values` with the value at `path` absent, sharing every branch it does not touch.
 *
 * @remarks Returns `values` itself when nothing is at the path. A key of a record is removed, so a group whose only value is cleared is empty. Arrays stay arrays, so the rows around the one cleared keep their indexes.
 */
export function withoutValueAt(values: unknown, path: string): unknown {
	const [head, ...rest] = path.split('.');
	if (head === undefined || values === null || typeof values !== 'object' || !Object.hasOwn(values, head)) {
		return values;
	}
	const current: unknown = Reflect.get(values, head);
	const next = rest.length === 0 ? undefined : withoutValueAt(current, rest.join('.'));
	if (Object.is(next, current)) return values;
	if (Array.isArray(values)) return values.with(Number(head), next);
	const copy: Record<string, unknown> = { ...values };
	if (next === undefined) delete copy[head];
	else copy[head] = next;
	return copy;
}

/**
 * `configValues` with a copy of `userDefaults` deep-merged over them.
 *
 * @remarks
 * `configValues` must be a tree the caller owns (`resolveFieldDefaults` builds a fresh one): it is not copied, and the
 * result shares its branches.
 */
export function mergeDefaults(
	configValues: Record<string, unknown>,
	userDefaults: Record<string, unknown> = {},
): Record<string, unknown> {
	return deepMerge(configValues, clonePlainValue(userDefaults)) as Record<string, unknown>;
}

/**
 * Resolve a field path through live array rows while keeping an array at the field itself intact.
 *
 * @remarks
 * A row index in the template addresses that row only, so a rendered path expands to itself.
 * An empty parent array produces no child paths; a field whose value is an empty array still returns its own path.
 * A path whose value is missing is returned as written, so a field of an absent group is still validated, except
 * below one of `lists`, the template paths of the list containers (`listTemplatePaths`): a list whose value is not
 * an array has no rows, so nothing below it has a path.
 */
export function expandFieldTemplatePaths(
	values: Record<string, unknown>,
	fieldTemplatePath: string,
	lists: ReadonlySet<string>,
): string[] {
	return expandTemplatePaths(values, fieldTemplatePath, false, lists);
}

/**
 * Expand a container's parent path through each live array row, including an array at the path's end.
 *
 * @remarks `lists` is read as in {@link expandFieldTemplatePaths}, a list at the path's end included.
 */
export function expandContainerParentPaths(
	values: Record<string, unknown>,
	fieldTemplatePath: string,
	lists: ReadonlySet<string>,
): string[] {
	return expandTemplatePaths(values, fieldTemplatePath, true, lists);
}

function expandTemplatePaths(
	values: Record<string, unknown>,
	fieldTemplatePath: string,
	expandTerminalArrays: boolean,
	lists: ReadonlySet<string>,
): string[] {
	const parts = fieldTemplatePath.split('.');
	const paths: string[] = [];
	let throughRows = false;
	const rowsEnd = expandTerminalArrays ? parts.length : parts.length - 1;
	/** Whether template part `index` is a list whose rows the path goes through. */
	const isListAt = (index: number): boolean => index < rowsEnd && lists.has(parts.slice(0, index + 1).join('.'));
	const listAtOrBelow = (index: number): boolean => parts.some((_, below) => below >= index && isListAt(below));

	function traverse(obj: unknown, currentParts: string[], remainingParts: string[]): void {
		if (remainingParts.length === 0) {
			paths.push(currentParts.join('.'));
			return;
		}

		const [nextPart, ...rest] = remainingParts;
		const at = parts.length - remainingParts.length;
		if (isReservedPathKey(nextPart)) {
			return;
		}

		const owned = typeof obj === 'object' && obj !== null && Object.hasOwn(obj, nextPart);
		const nextValue = owned ? (obj as Record<string, unknown>)[nextPart] : undefined;

		if (nextValue === undefined) {
			if (listAtOrBelow(at)) throughRows = true;
			else paths.push([...currentParts, ...remainingParts].join('.'));
			return;
		}

		if (Array.isArray(nextValue) && !isRowIndex(rest[0])) {
			if (rest.length === 0 && !expandTerminalArrays) {
				paths.push([...currentParts, nextPart].join('.'));
				return;
			}

			throughRows = true;
			for (let index = 0; index < nextValue.length; index += 1) {
				traverse(nextValue[index], [...currentParts, nextPart, String(index)], rest);
			}
			return;
		}

		if (isListAt(at) && !Array.isArray(nextValue)) throughRows = true;
		else traverse(nextValue, [...currentParts, nextPart], rest);
	}

	traverse(values, [], parts);
	return paths.length > 0 ? paths : throughRows ? [] : [fieldTemplatePath];
}

/** Deep copy of plain objects and arrays into null-prototype value maps, skipping reserved path keys. */
export function clonePlainValue(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(clonePlainValue);
	}

	if (isPlainObject(value)) {
		const copy = createValueObject();
		for (const [key, child] of Object.entries(value)) {
			if (isReservedPathKey(key)) {
				continue;
			}
			copy[key] = clonePlainValue(child);
		}
		return copy;
	}

	return value;
}

function deepMerge(base: unknown, override: unknown): unknown {
	if (Array.isArray(base) && Array.isArray(override)) {
		return override.map((value, index) => deepMerge(base[index], value));
	}

	if (isPlainObject(base) && isPlainObject(override)) {
		const result = createValueObject();
		for (const [key, value] of Object.entries(base)) {
			if (!isReservedPathKey(key)) {
				result[key] = value;
			}
		}
		for (const [key, value] of Object.entries(override)) {
			if (isReservedPathKey(key)) {
				continue;
			}
			result[key] = Object.hasOwn(result, key) ? deepMerge(result[key], value) : value;
		}
		return result;
	}

	return override === undefined ? base : override;
}

/**
 * Drops array indices from a rendered field path.
 *
 * @remarks
 * Constraint metadata collection walks the config, where array length is
 * unknown, so it records the authored template (`contacts.email`). The renderer
 * emits the composed path (`contacts.0.email`).
 */
export function templatePath(path: string): string {
	return path
		.split('.')
		.filter((segment) => !isRowIndex(segment))
		.join('.');
}
