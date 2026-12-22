import type { AsyncAnswerCache } from '../types.js';

/** What makes two `async` rule requests the same request. */
export interface AsyncValidationRequest {
	readonly method: string;
	readonly url: string;
	readonly headers?: Readonly<Record<string, string>>;
	readonly payload: Readonly<Record<string, unknown>>;
}

interface CacheEntry {
	readonly answer: unknown;
	readonly timestamp: number;
	readonly ttl: number;
}

const sortedKeys = (record: Readonly<Record<string, unknown>> = {}) =>
	Object.fromEntries(
		Object.keys(record)
			.toSorted()
			.map((key) => [key, record[key]]),
	);

/** Key of a request: its method, url, headers and payload, each record in key order at its top level. */
export const asyncRequestKey = ({ method, url, headers, payload }: AsyncValidationRequest) =>
	JSON.stringify([method, url, sortedKeys(headers), sortedKeys(payload)]);

const DEFAULT_TTL = 5 * 60 * 1000;
const MAX_ENTRIES = 1000;

/**
 * The answer under `key` (for a request, {@link asyncRequestKey}) if it is younger than both `ttl` and the entry's own
 * TTL, else `undefined`.
 *
 * @remarks
 * The cache holds the answer, not a verdict: each rule reads it by its own `expectedResponse`, `message` and `cacheTTL`,
 * so a rule whose request was already answered reuses that answer and never another rule's verdict. An entry's own TTL,
 * that of the rule that wrote it, caps how long any rule can read it. An answer is fresh while its age is below the TTL,
 * so a TTL of `0` reads nothing.
 */
export function readAnswer(cache: AsyncAnswerCache, key: string, ttl: number = DEFAULT_TTL): unknown {
	const entry = cache.get(key) as CacheEntry | undefined;
	if (!entry) return undefined;
	const age = Date.now() - entry.timestamp;
	if (age >= entry.ttl) {
		cache.delete(key);
		return undefined;
	}
	return age >= ttl ? undefined : entry.answer;
}

/** Keeps `answer` under `key`, dropping the expired entries and, past {@link MAX_ENTRIES}, the oldest. */
export function writeAnswer(cache: AsyncAnswerCache, key: string, answer: unknown, ttl: number = DEFAULT_TTL): void {
	const now = Date.now();
	for (const [other, entry] of cache as Map<string, CacheEntry>) {
		if (now - entry.timestamp >= entry.ttl) cache.delete(other);
	}
	cache.delete(key);
	cache.set(key, { answer, timestamp: now, ttl } satisfies CacheEntry);
	if (cache.size > MAX_ENTRIES) {
		const [oldest] = cache.keys();
		cache.delete(oldest);
	}
}
