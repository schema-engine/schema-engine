import * as z from 'zod/mini';
import type { FormFetch } from '../../../lib/form-fetch.js';
import { formDataEntries } from '../../../lib/form-data-entries.js';
import { fetchUntil, unbound } from '../../../lib/form-fetch.js';
import { asyncRequestKey, readAnswer, writeAnswer, type AsyncValidationRequest } from './cache.js';
import { isOwnAsyncPayloadKey, type AsyncRule, type ValidationContext } from '../types.js';
import { isEmpty } from '../empty.js';
import { exactKey } from '../../../lib/exact-key.js';
import { REPORTED_PARAMS, REPORTED_TEXT, ValidationSuperseded, ValidationUnavailable } from '../errors.js';

/**
 * Expected response format for validation success determination
 */
export type AsyncValidationResponse = NonNullable<AsyncRule['expectedResponse']>;

/**
 * Resolves dependency values through the field's validation context.
 *
 * @remarks
 * Dependencies are field *references*, so they resolve like any other: a bare
 * name is a sibling and a dotted name is absolute. Reading them off a flat map
 * instead — as this did — dropped every nested dependency and pinned every
 * array-row dependency to row zero.
 */
function resolveDependencies(dependencies: string[] | undefined, context: ValidationContext): Record<string, unknown> {
	if (!dependencies?.length) {
		return {};
	}

	return Object.fromEntries(
		dependencies.map((dep) => [dep, context.resolve(dep)] as const).filter(([, value]) => value !== undefined),
	);
}

/**
 * The request payload: the field's `value`, the resolved `dependsOn` and the rule's `extraPayload`.
 *
 * @remarks
 * `value` and `dependsOn` are the rule's own, so an `extraPayload` key that names them, or a dotted name under them
 * (keys `validateForm` already refuses), is dropped rather than replacing them. `dependsOn` is absent with no
 * dependency value.
 */
function createValidationPayload(
	value: unknown,
	dependsOn: Record<string, unknown>,
	extraPayload: Record<string, unknown> = {},
): Record<string, unknown> {
	return {
		value,
		...(Object.keys(dependsOn).length > 0 && { dependsOn }),
		...Object.fromEntries(Object.entries(extraPayload).filter(([key]) => !isOwnAsyncPayloadKey(key))),
	};
}

/**
 * Whether two answers hold the same data, whatever the order of their keys.
 *
 * @remarks
 * Not `sameContent`, which reads an object that is not a plain record of this realm as equal only to itself: an answer
 * parsed by a custom `fetch`, or an `expectedResponse` written in another realm (an iframe, a `vm` context), holds the
 * same data.
 */
function sameAnswer(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a) || Array.isArray(b)) {
		return (
			Array.isArray(a) &&
			Array.isArray(b) &&
			a.length === b.length &&
			a.every((item, i) => sameAnswer(item, b[i]))
		);
	}
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every((key) => Object.hasOwn(right, key) && sameAnswer(left[key], right[key]))
	);
}

/**
 * Whether the answer of the endpoint says the value is valid.
 *
 * @remarks
 * With `expectedResponse` the answer must equal it structurally. Without, an answer is a boolean, or an
 * object whose `valid` (else `success`) is a boolean. Anything else is no answer about the value: it throws
 * `ValidationUnavailable`, so it is never a field error and never cached.
 */
function isValidationSuccessful(data: unknown, expectedResponse?: AsyncValidationResponse): boolean {
	if (expectedResponse) return sameAnswer(data, expectedResponse);
	if (typeof data === 'boolean') return data;
	if (typeof data === 'object' && data !== null) {
		const { valid, success } = data as Record<string, unknown>;
		if (typeof valid === 'boolean') return valid;
		if (typeof success === 'boolean') return success;
	}
	throw new ValidationUnavailable();
}

/**
 * Extracts error message from validation response with proper priority.
 */
function getErrorMessage(data: unknown, fallbackMessage?: string): string | undefined {
	if (typeof data === 'object' && data !== null) {
		const obj = data as Record<string, unknown>;
		return (obj.message as string) || (obj.error as string) || fallbackMessage;
	}
	return fallbackMessage;
}

/**
 * Handles validation failure by adding an issue to the Zod Mini context, with the text and params the service reported.
 */
function handleValidationFailure(
	ctx: z.core.$RefinementCtx,
	text: string | undefined,
	params?: Readonly<Record<string, unknown>>,
): void {
	const reported = {
		...(text === undefined ? {} : { [REPORTED_TEXT]: text }),
		...(params === undefined ? {} : { [REPORTED_PARAMS]: params }),
	};
	ctx.addIssue({ code: 'custom', ...(Object.keys(reported).length === 0 ? {} : { params: reported }) });
}

/**
 * `url` with `body`, the JSON payload, set in its query as the entries of {@link formDataEntries}, the form's one
 * wire format, as the `submit` action sends them. The payload owns the names of its keys: a parameter the URL
 * already has under a payload key, or a dotted name under one, is replaced, even when that key sends nothing.
 *
 * @remarks
 * The entries come from the parsed JSON body, so the query holds what the body would: a `Date` is its ISO text, and
 * a `File` and an `undefined` send nothing; the string filter only narrows the entry type, as no `Blob` survives the
 * round trip. The URL is split by hand rather than parsed with `URL`, which needs a base and would rewrite a
 * path-relative URL: the path stays as authored, for `fetch` to resolve, while the query the URL already has is
 * re-serialized by `URLSearchParams`. The fragment is dropped, as `fetch` never sends it.
 */
function withQuery(url: string, body: string): string {
	const [target] = url.split('#', 1);
	const queryAt = target.indexOf('?');
	const params = new URLSearchParams(queryAt === -1 ? '' : target.slice(queryAt + 1));
	const payload = JSON.parse(body) as Record<string, unknown>;
	const keys = Object.keys(payload);
	for (const name of new Set(params.keys())) {
		if (keys.some((key) => name === key || name.startsWith(`${key}.`))) params.delete(name);
	}
	for (const [name, text] of formDataEntries(payload)) if (typeof text === 'string') params.append(name, text);
	return `${queryAt === -1 ? target : target.slice(0, queryAt)}?${params}`;
}

/**
 * Sends `request` through `fetch` and returns the endpoint's answer: a GET carries the payload in the URL's
 * query, any other method as a JSON body. A failed request, a non-ok status or a non-JSON body throws
 * `ValidationUnavailable`.
 */
async function fetchAnswer(fetch: FormFetch, { method, url, headers, payload }: AsyncValidationRequest) {
	try {
		const body = JSON.stringify(payload);
		const response =
			method === 'GET'
				? await fetch(withQuery(url, body), { method, headers })
				: await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return (await response.json()) as unknown;
	} catch (cause) {
		throw new ValidationUnavailable({ cause });
	}
}

/**
 * What an asynchronous check needs to make its answer shared: where it is cached, what makes two checks the same
 * pending work, how to ask and how to read the answer.
 */
interface AnswerRequest<TAnswer, TRead> {
	/** The cache key of the answer, absent for a check with no exact key; `disableCache` or a `cacheTTL` of 0 reads none. */
	readonly cacheKey?: string;
	readonly cacheTTL?: number;
	readonly disableCache?: boolean;
	/** Milliseconds a check waits for a newer one of the same `debounceKey` and `debounceInput`; no wait when 0 or absent. */
	readonly debounce?: number;
	readonly debounceKey: string;
	readonly debounceInput: string;
	/** Asks for the answer through `fetch`, which `signal` ends. */
	ask(fetch: FormFetch, signal: AbortSignal | undefined): Promise<TAnswer>;
	/** What the rule makes of the answer; it throws `ValidationUnavailable` for an answer that says nothing about the value. */
	read(answer: TAnswer): TRead;
}

/**
 * The rule's reading of the answer to a check, from the cache or from a new request: the code the built-in `async` rule
 * and {@link createAsyncRuleHandler} share.
 *
 * @remarks
 * A debounced request replaced by one of the same value shares that request's answer, which each rule reads by
 * its own options, as it does a cached one. An answer is cached only once the rule that requested it could read
 * it, so an outage or no answer for that rule is never cached; a rule that cannot read another rule's cached
 * answer reports it unavailable until that answer expires.
 *
 * `fetch` and `signal` go to `ask` for the check that makes the request. A debounced request is not ended by the
 * check that started it alone: it is ended when every check waiting for it has been overtaken, so a replaced check
 * of the same value never cancels the request a later one still waits for. A request ended that way throws
 * `ValidationSuperseded`, whatever `ask` threw.
 */
async function answered<TAnswer, TRead>(
	context: ValidationContext,
	request: AnswerRequest<TAnswer, TRead>,
): Promise<TRead> {
	const { cacheKey } = request;
	const { answerCache } = context;
	const kept =
		request.disableCache || cacheKey === undefined || !answerCache
			? undefined
			: { cache: answerCache, key: cacheKey };
	const cached = kept && readAnswer(kept.cache, kept.key, request.cacheTTL);
	if (cached !== undefined) return request.read(cached as TAnswer);

	const ask = async (fetch: FormFetch, signal: AbortSignal | undefined): Promise<TAnswer> => {
		if (signal?.aborted) throw new ValidationSuperseded();
		try {
			return await request.ask(fetch, signal);
		} catch (error) {
			if (signal?.aborted) throw new ValidationSuperseded();
			throw error;
		}
	};
	let answer: TAnswer;
	if (!request.debounce || request.debounce <= 0) {
		answer = await ask(context.fetch, context.signal);
	} else {
		const outcome = await context.debounceScope.debounce(
			(shared) => {
				const base = unbound(context.fetch);
				return ask(shared ? fetchUntil(base, shared) : base, shared);
			},
			request.debounce,
			request.debounceKey,
			request.debounceInput,
			context.signal,
		);
		if (outcome.status !== 'completed') throw new ValidationSuperseded();
		answer = outcome.value;
	}
	const read = request.read(answer);
	if (kept) writeAnswer(kept.cache, kept.key, answer, request.cacheTTL);
	return read;
}

/**
 * Creates a Zod Mini async validation handler for server-side validation.
 *
 * @remarks
 * Its requests, debounce and cache are those of {@link answered}.
 */
export function createAsyncValidationHandler(rule: AsyncRule, context: ValidationContext) {
	return z.unknown().check(
		z.superRefine(async (value: unknown, ctx) => {
			if (isEmpty(value)) {
				return;
			}

			const dependsOn = resolveDependencies(rule.dependencies, context);

			/**
			 * Skip validation if any dependency field is empty.
			 * This ensures all required context is available before making API calls.
			 */
			if (rule.dependencies?.length) {
				const hasEmptyDependencies = rule.dependencies.some((dep) => {
					const depValue = context.resolve(dep);
					return isEmpty(depValue);
				});

				if (hasEmptyDependencies) {
					return;
				}
			}

			const payload = createValidationPayload(value, dependsOn, rule.extraPayload);
			const request: AsyncValidationRequest = {
				method: rule.method ?? 'POST',
				url: rule.url,
				headers: rule.headers,
				payload,
			};
			const stablePayload = createValidationPayload(undefined, dependsOn, rule.extraPayload);

			const answer = await answered(context, {
				cacheKey: asyncRequestKey(request),
				cacheTTL: rule.cacheTTL,
				disableCache: rule.disableCache,
				debounce: rule.debounce,
				debounceKey: `async-validation:${context.fieldPath}:${asyncRequestKey({ ...request, payload: stablePayload })}`,
				debounceInput: JSON.stringify(value),
				ask: (fetch) => fetchAnswer(fetch, request),
				read: (data: unknown) => ({ data, valid: isValidationSuccessful(data, rule.expectedResponse) }),
			});
			if (!answer.valid) handleValidationFailure(ctx, getErrorMessage(answer.data, rule.message));
		}),
	);
}

/**
 * What a check of {@link createAsyncRuleHandler} answers: whether the value is valid, and when it is not, the text and the
 * params to report.
 *
 * @remarks `params` reach the issue after the registration's own `params` (an answer's key replaces the rule's of the same name), so a formatter keyed by the rule's `$type` can read a sub-case such as `reason`. Values must be serializable.
 */
export type AsyncCheckAnswer =
	| boolean
	| { readonly valid: boolean; readonly message?: string; readonly params?: Readonly<Record<string, unknown>> };

/** What a check of {@link createAsyncRuleHandler} receives besides the value. */
export interface AsyncCheckContext<TRule extends { $type: string }> {
	/** The rule being checked, as the registration's schema parsed it. */
	readonly rule: TRule;
	/** The engine's `fetch`, ended with `signal`: a check that makes its requests through it needs no abort code. */
	readonly fetch: FormFetch;
	/** Aborts when the check is overtaken. Pass it on to anything that waits other than `fetch`. */
	readonly signal?: AbortSignal;
	/**
	 * The current value of each reference the registration declares through `dependsOn`, by the reference as authored.
	 *
	 * @remarks
	 * The only way a check reads another field, and the whole of what the answer cache is keyed by besides the rule and
	 * the value: see {@link createAsyncRuleHandler} for a dependency that has no exact key.
	 */
	readonly dependsOn: Readonly<Record<string, unknown>>;
}
/** How {@link createAsyncRuleHandler} runs a check. */
export interface AsyncRuleOptions {
	/** Milliseconds to wait for a newer check of the same field and rule before asking; no wait when absent or 0. */
	readonly debounce?: number;
	/** How long an answer stays fresh, in ms; 0 reads none. Five minutes when absent. */
	readonly cacheTTL?: number;
	/** Turns the answer cache off. */
	readonly disableCache?: boolean;
	/**
	 * What a check that throws `ValidationUnavailable` does: `'block'` (the default) reports that the rule could not run, so
	 * a submit fails; `'pass'` lets the value through, for a live check that only advises because the server checks again on
	 * submit. A pass is never cached, so the next check asks again.
	 */
	readonly onUnavailable?: 'block' | 'pass';
}

let handlerCount = 0;
let unkeyedCount = 0;
const unkeyedRules = new WeakMap<object, string>();

/** The name of a rule in a debounce key: its exact key, else one of its own, so two such rules never replace each other. */
function ruleName(rule: object, key: string | undefined): string {
	if (key !== undefined) return key;
	let name = unkeyedRules.get(rule);
	if (name === undefined) {
		name = `unkeyed:${++unkeyedCount}`;
		unkeyedRules.set(rule, name);
	}
	return name;
}

/**
 * Builds the `handler` of a custom async rule from a function that checks one value.
 *
 * @remarks
 * The rule shares the built-in `async` rule's debounce, overtaken handling and answer cache. An empty value passes, as
 * `required` is what rejects it. `check` answers `true`, `false` or `{ valid, message, params }`, and throws
 * `ValidationUnavailable` when the service cannot answer; any other throw is a failure to run.
 *
 * The cache key is the rule, the value and the values of the references the registration declares through `dependsOn`,
 * so `check` must be a function of those and of the network. It has no other way to read a field, and is called even when
 * a dependency is empty: it decides what that means. A change of a declared field is also what re-validates the field.
 * Each handler has its own entries, and a check that answers with `params` reports them on the issue.
 *
 * When the rule, the value or a dependency is not plain JSON data (a `File`, a `Set`, a `Map`, a `Date`, a `BigInt`,
 * `NaN`), it has no exact key: no cached answer is read or written and no debounced request is shared, though the
 * debounce still waits and a newer check still replaces the older one.
 */
export function createAsyncRuleHandler<TRule extends { $type: string }>(
	check: (value: unknown, context: AsyncCheckContext<TRule>) => Promise<AsyncCheckAnswer> | AsyncCheckAnswer,
	{ debounce, cacheTTL, disableCache, onUnavailable = 'block' }: AsyncRuleOptions = {},
): (rule: TRule, context: ValidationContext) => z.ZodMiniType {
	const id = ++handlerCount;
	return (rule, context) =>
		z.unknown().check(
			z.superRefine(async (value: unknown, ctx) => {
				if (isEmpty(value)) return;
				const dependsOn = Object.fromEntries(
					(context.dependsOn ?? []).map((reference) => [reference, context.resolve(reference)] as const),
				);
				const ruleKey = exactKey(rule);
				const dependencyKey = exactKey(
					Object.fromEntries(Object.entries(dependsOn).filter(([, dependency]) => dependency !== undefined)),
				);
				const valueKey = exactKey(value);
				const answerKey =
					ruleKey === undefined || dependencyKey === undefined || valueKey === undefined
						? undefined
						: `${dependencyKey}:${valueKey}`;
				let verdict: Exclude<AsyncCheckAnswer, boolean>;
				try {
					verdict = await answered(context, {
						cacheKey: answerKey === undefined ? undefined : `async-rule:${id}:${ruleKey}:${answerKey}`,
						cacheTTL,
						disableCache,
						debounce,
						debounceKey: `async-rule:${id}:${ruleName(rule, ruleKey)}:${context.fieldPath}`,
						debounceInput: answerKey ?? `unshared:${++unkeyedCount}`,
						ask: async (fetch, signal) =>
							check(value, {
								rule,
								fetch,
								signal,
								dependsOn,
							}),
						read: (answer: AsyncCheckAnswer) => (typeof answer === 'boolean' ? { valid: answer } : answer),
					});
				} catch (error) {
					if (onUnavailable === 'pass' && error instanceof ValidationUnavailable) return;
					throw error;
				}
				if (!verdict.valid) handleValidationFailure(ctx, verdict.message, verdict.params);
			}),
		);
}
