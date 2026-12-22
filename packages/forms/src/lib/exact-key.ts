import { isPlainObject } from './is-plain-object.js';

/** The text of a value that has an exact one, or `undefined` for a value that has none. */
function written(value: unknown, parents: readonly object[]): string | undefined {
	if (value === null) return 'null';
	switch (typeof value) {
		case 'string':
			return JSON.stringify(value);
		case 'boolean':
			return String(value);
		case 'number':
			return Number.isFinite(value) && !Object.is(value, -0) ? String(value) : undefined;
		case 'object':
			break;
		default:
			return undefined;
	}
	if (parents.includes(value)) return undefined;
	const inside = [...parents, value];
	const names = Reflect.ownKeys(value).length;
	if (Array.isArray(value)) {
		if (names !== value.length + 1) return undefined;
		const items = Array.from(value, (item: unknown) => written(item, inside));
		return items.includes(undefined) ? undefined : `[${items.join(',')}]`;
	}
	if (!isPlainObject(value)) return undefined;
	const keys = Object.keys(value);
	if (names !== keys.length) return undefined;
	const members: string[] = [];
	for (const key of keys.toSorted()) {
		const text = written(value[key], inside);
		if (text === undefined) return undefined;
		members.push(`${JSON.stringify(key)}:${text}`);
	}
	return `{${members.join(',')}}`;
}

/**
 * The text that tells one value from another, for a key of an answer: its JSON with the keys of every object in order,
 * so two objects written differently that hold the same members are one key.
 *
 * @remarks
 * `undefined` for a value that has no exact text, whose answer is never cached or shared: one JSON would write as
 * something else or lose (a `Map`, a `Set`, a `File`, a `Date`, a class instance, `NaN`, `Infinity`, `-0`, a `bigint`,
 * an `undefined` member, a function, a symbol key, a hole or a named property of a list) and a cycle. Two of them that differ must not share an answer.
 */
export function exactKey(value: unknown): string | undefined {
	return written(value, []);
}

const objectNames = new WeakMap<object, string>();
let namedObjects = 0;

/**
 * A text two values share only when they are the same: the {@link exactKey} of a value that has one, else a name kept
 * for the very object, or the text of a primitive.
 *
 * @remarks For work in progress, never for a kept answer: an object can change under its name.
 */
export function identityText(value: unknown): string {
	const key = exactKey(value);
	if (key !== undefined) return key;
	if ((typeof value !== 'object' || value === null) && typeof value !== 'function') {
		return `${typeof value}:${String(value)}`;
	}
	let name = objectNames.get(value);
	if (name === undefined) {
		name = `object:${++namedObjects}`;
		objectNames.set(value, name);
	}
	return name;
}
