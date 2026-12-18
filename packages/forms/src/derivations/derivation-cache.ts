/** How many answers the cache keeps for one derivation. */
export const DERIVATION_CACHE_LIMIT = 32;

/** What `JSON.stringify` writes of an object with its keys in order, at every depth. */
const inKeyOrder = (_key: string, value: unknown): unknown =>
	typeof value === 'object' && value !== null && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
		: value;

/**
 * The text that tells one set of inputs from another: their JSON with the keys of every object in order, so two objects
 * written differently that hold the same members are one key.
 *
 * @remarks `undefined` for inputs with no JSON, a `bigint` or a cycle, which are never cached.
 */
export function inputsKey(inputs: unknown): string | undefined {
	try {
		return JSON.stringify(inputs, inKeyOrder);
	} catch {
		return undefined;
	}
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
