export { exactKey as inputsKey } from '../lib/exact-key.js';

/** How many answers the cache keeps for one derivation. */
export const DERIVATION_CACHE_LIMIT = 32;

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
