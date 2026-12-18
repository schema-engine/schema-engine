import { isPlainObject } from '../lib/is-plain-object.js';

/**
 * Whether two values hold the same content: primitives by `Object.is`, arrays and plain records member by member, and any
 * other object (a `Map`, a `File`, a class instance) by reference.
 *
 * @remarks
 * Safe for a value that refers to itself: a pair of objects met again while it is being compared is taken as equal, which
 * is what comparing two graphs of the same shape means. A derivation's answer may be any value its `output` accepts, so
 * the store cannot assume a tree.
 */
export function sameContent(a: unknown, b: unknown, met: WeakMap<object, WeakSet<object>> = new WeakMap()): boolean {
	if (Object.is(a, b)) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	const array = Array.isArray(a);
	if (array !== Array.isArray(b)) return false;
	if (!array && !(isPlainObject(a) && isPlainObject(b))) return false;
	let partners = met.get(a);
	if (partners?.has(b)) return true;
	if (!partners) {
		partners = new WeakSet();
		met.set(a, partners);
	}
	partners.add(b);
	if (array) {
		const items = b as unknown[];
		return a.length === items.length && a.every((item, index) => sameContent(item, items[index], met));
	}
	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every((key) => Object.hasOwn(right, key) && sameContent(left[key], right[key], met))
	);
}
