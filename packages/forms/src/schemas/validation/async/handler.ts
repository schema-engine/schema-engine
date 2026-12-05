import * as z from 'zod/mini';
import type { FormFetch } from '../../../lib/form-fetch.js';
import { formDataEntries } from '../../../lib/form-data-entries.js';
import { asyncRequestKey, asyncValidationCacheFor, type AsyncValidationRequest } from './cache.js';
import { isOwnAsyncPayloadKey, type AsyncRule, type ValidationContext } from '../types.js';
import { isEmpty } from '../empty.js';
import { REPORTED_TEXT, ValidationSuperseded, ValidationUnavailable } from '../errors.js';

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

/** Whether two answers hold the same data, whatever the order of their keys. */
function sameData(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a) || Array.isArray(b)) {
		return (
			Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameData(item, b[i]))
		);
	}
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every((key) => Object.hasOwn(right, key) && sameData(left[key], right[key]))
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
	if (expectedResponse) return sameData(data, expectedResponse);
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
 * Handles validation failure by adding an issue to the Zod Mini context.
 */
function handleValidationFailure(ctx: z.core.$RefinementCtx, text: string | undefined): void {
	ctx.addIssue({
		code: 'custom',
		...(text === undefined ? {} : { params: { [REPORTED_TEXT]: text } }),
	});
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
 * Creates a Zod Mini async validation handler for server-side validation.
 *
 * @remarks
 * A debounced request replaced by one of the same value shares that request's answer, which each rule reads by
 * its own options, as it does a cached one. An answer is cached only once the rule that requested it could read
 * it, so an outage or no answer for that rule is never cached; a rule that cannot read another rule's cached
 * answer reports it unavailable until that answer expires.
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
			const cache = rule.disableCache ? undefined : asyncValidationCacheFor(context.fetch);

			const requestAnswer = async (): Promise<unknown> => {
				if (!rule.debounce || rule.debounce <= 0) return fetchAnswer(context.fetch, request);
				const stablePayload = createValidationPayload(undefined, dependsOn, rule.extraPayload);
				const outcome = await context.debounceScope.debounce(
					() => fetchAnswer(context.fetch, request),
					rule.debounce,
					`async-validation:${context.fieldPath}:${asyncRequestKey({ ...request, payload: stablePayload })}`,
					JSON.stringify(value),
				);
				if (outcome.status !== 'completed') throw new ValidationSuperseded();
				return outcome.value;
			};

			const cached = cache?.get(request, rule.cacheTTL);
			const answer = cached === undefined ? await requestAnswer() : cached;
			const valid = isValidationSuccessful(answer, rule.expectedResponse);
			if (cached === undefined) cache?.set(request, answer, rule.cacheTTL);
			if (!valid) handleValidationFailure(ctx, getErrorMessage(answer, rule.message));
		}),
	);
}
