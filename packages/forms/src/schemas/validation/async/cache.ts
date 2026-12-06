import type { FormFetch } from '../../../lib/form-fetch.js';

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

/**
 * In-memory cache of the answers an `async` rule's endpoint gave, by request.
 *
 * @remarks
 * It holds the answer, not a verdict: each rule reads it by its own `expectedResponse`, `message` and `cacheTTL`,
 * so a rule whose request was already answered reuses that answer and never another rule's verdict. An entry's
 * own TTL, that of the rule that wrote it, caps how long any rule can read it.
 */
class AsyncValidationCache {
	private readonly cache = new Map<string, CacheEntry>();
	private readonly defaultTTL = 5 * 60 * 1000;
	private readonly maxSize = 1000;

	/**
	 * The answer to `request` if it is younger than both `ttl` and the entry's own TTL, else `undefined`.
	 *
	 * @remarks An answer is fresh while its age is below the TTL, so a TTL of `0` reads nothing.
	 */
	get(request: AsyncValidationRequest, ttl?: number): unknown {
		const key = asyncRequestKey(request);
		const entry = this.cache.get(key);
		if (!entry) return undefined;
		const age = Date.now() - entry.timestamp;
		if (age >= entry.ttl) {
			this.cache.delete(key);
			return undefined;
		}
		return age >= (ttl ?? this.defaultTTL) ? undefined : entry.answer;
	}

	set(request: AsyncValidationRequest, answer: unknown, ttl?: number): void {
		const now = Date.now();
		for (const [key, entry] of this.cache) {
			if (now - entry.timestamp >= entry.ttl) this.cache.delete(key);
		}
		const key = asyncRequestKey(request);
		this.cache.delete(key);
		this.cache.set(key, { answer, timestamp: now, ttl: ttl ?? this.defaultTTL });
		if (this.cache.size > this.maxSize) {
			const [oldest] = this.cache.keys();
			this.cache.delete(oldest);
		}
	}
}

const cachesByFetch = new WeakMap<FormFetch, AsyncValidationCache>();

/**
 * The answer cache of the rules whose requests go through `fetch`.
 * Expired entries are evicted lazily on get/set.
 *
 * @remarks
 * Keyed by the request function, so an answer is served only to a rule whose `fetch` produced it: an engine whose
 * `fetch` refuses or allowlists never reads what another engine's `fetch` answered. Engines given the same `fetch`, or
 * none (the global one), share a cache, as they share the function; a CSRF policy wraps the `fetch` per engine, so each
 * such engine has its own.
 */
export function asyncValidationCacheFor(fetch: FormFetch): AsyncValidationCache {
	let cache = cachesByFetch.get(fetch);
	if (!cache) {
		cache = new AsyncValidationCache();
		cachesByFetch.set(fetch, cache);
	}
	return cache;
}
