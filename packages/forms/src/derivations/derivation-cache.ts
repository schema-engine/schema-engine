import { isPlainObject } from '../lib/is-plain-object.js';

/** How many answers the cache keeps for one derivation. */
export const DERIVATION_CACHE_LIMIT = 32;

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
	if (Array.isArray(value)) {
		const items = Array.from(value, (item: unknown) => written(item, inside));
		return items.includes(undefined) ? undefined : `[${items.join(',')}]`;
	}
	if (!isPlainObject(value)) return undefined;
	const members: string[] = [];
	for (const key of Object.keys(value).toSorted()) {
		const text = written(value[key], inside);
		if (text === undefined) return undefined;
		members.push(`${JSON.stringify(key)}:${text}`);
	}
	return `{${members.join(',')}}`;
}

/**
 * The text that tells one set of inputs from another: their JSON with the keys of every object in order, so two objects
 * written differently that hold the same members are one key.
 *
 * @remarks
 * `undefined` for inputs that have no exact text, which are never cached: a value JSON would write as something else
 * or lose (a `Map`, a `Set`, a `File`, a `Date`, a class instance, `NaN`, `Infinity`, `-0`, a `bigint`, an `undefined`
 * member, a function) and a cycle. Two of them that differ must not share an answer.
 */
export function inputsKey(inputs: unknown): string | undefined {
	return written(inputs, []);
}

/** The answers a derivation that runs over time gave, by derivation id and the key of the inputs. */
export interface DerivationCache {
	/** The answer kept for `key`, in an object so an answer that is `undefined` is no miss, or `undefined` when there is none. */
	read(id: string, key: string): { readonly value: unknown } | undefined;
	write(id: string, key: string, value: unknown): void;
	clear(): void;
}

/**
 * Keeps the newest `limit` answers of each derivation, by the key of the inputs they answered.
 *
 * @remarks An entry written again becomes the newest, and a read does not refresh one: the oldest written is dropped.
 */
export function createDerivationCache(limit: number = DERIVATION_CACHE_LIMIT): DerivationCache {
	const answers = new Map<string, Map<string, unknown>>();
	return {
		read: (id, key) => {
			const kept = answers.get(id);
			return kept?.has(key) ? { value: kept.get(key) } : undefined;
		},
		write: (id, key, value) => {
			const kept = answers.get(id) ?? new Map<string, unknown>();
			answers.set(id, kept);
			kept.delete(key);
			kept.set(key, value);
			for (const oldest of kept.keys()) {
				if (kept.size <= limit) break;
				kept.delete(oldest);
			}
		},
		clear: () => answers.clear(),
	};
}
