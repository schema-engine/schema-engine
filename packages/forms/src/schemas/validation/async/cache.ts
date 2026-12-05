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
 * It holds the answer, not a verdict: each rule reads it by its own `expectedResponse` and `message`, so rules
 * that make the same request share one answer and never one another's verdict.
 */
class AsyncValidationCache {
	private readonly cache = new Map<string, CacheEntry>();
	private readonly defaultTTL = 5 * 60 * 1000;
	private readonly maxSize = 1000;

	private evictStale(): void {
		const now = Date.now();
		for (const [key, entry] of this.cache) {
			if (now - entry.timestamp > entry.ttl) this.cache.delete(key);
		}
		const excess = this.cache.size - this.maxSize;
		if (excess > 0) {
			for (const key of Array.from(this.cache.keys()).slice(0, excess)) this.cache.delete(key);
		}
	}

	/** The answer to `request`, or `undefined` when none is cached or it expired. */
	get(request: AsyncValidationRequest): unknown {
		const key = asyncRequestKey(request);
		const entry = this.cache.get(key);
		if (!entry) return undefined;
		if (Date.now() - entry.timestamp > entry.ttl) {
			this.cache.delete(key);
			return undefined;
		}
		return entry.answer;
	}

	set(request: AsyncValidationRequest, answer: unknown, customTTL?: number): void {
		this.evictStale();
		this.cache.set(asyncRequestKey(request), {
			answer,
			timestamp: Date.now(),
			ttl: customTTL || this.defaultTTL,
		});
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
