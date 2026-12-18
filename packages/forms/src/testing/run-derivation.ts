import type { StandardSchemaV1 } from '@standard-schema/spec';
import { safeParseStandardSchema } from '@schema-engine/registry';
import { evaluateDerivation, pathText } from '../derivations/evaluate.js';
import type { AnyDerivationRegistration, DerivedResult } from '../derivations/types.js';
import { derivationFetch, normalizeOrigins } from '../derivations/origin-fetch.js';
import type { FormFetch } from '../lib/form-fetch.js';

/** What {@link runDerivation} runs a registration over. */
export interface RunDerivationOptions<TRegistration extends AnyDerivationRegistration> {
	/** The entry's own keys, as a form document writes them: checked by the registration's `schema`, as `validateForm` checks them. */
	readonly config: StandardSchemaV1.InferInput<TRegistration['schema']>;
	/** The resolved value of each input by name, as the engine reads them from the fields. */
	readonly inputs: Readonly<Record<string, unknown>>;
	/** The request function `derive` receives. Without one, a request `derive` makes is refused, so a test never reaches the network by accident. */
	readonly fetch?: FormFetch;
	/** The id the entry would have in a form, which the issues of the result name. Defaults to the `$type`. */
	readonly id?: string;
	/**
	 * The origins `derive` may reach beside the page's own, which a form gets from `createFormEngine({ derivationOrigins })`.
	 *
	 * @remarks In a test with no page (the Node test environment) only these are reachable, and a URL must be absolute.
	 */
	readonly origins?: readonly string[];
}

/**
 * What {@link runDerivation} gives for a registration: a result for a `derive` that answers at once, a promise of it for
 * one that answers with a promise, and either when the registration does not say which.
 */
export type DerivationRun<TRegistration extends AnyDerivationRegistration> =
	ReturnType<TRegistration['derive']> extends PromiseLike<unknown>
		? Promise<DerivedResult>
		: Extract<ReturnType<TRegistration['derive']>, PromiseLike<unknown>> extends never
			? DerivedResult
			: DerivedResult | Promise<DerivedResult>;

const noFetch: FormFetch = () => Promise.reject(new Error('runDerivation was given no fetch'));

/**
 * Runs a derivation registration the way the engine does and returns the result it would hold.
 *
 * @remarks
 * Checks `config` with the registration's `schema`, then runs `input`, `derive` and `output` through the same function the
 * form runtime uses, so a test fails exactly where a form would show `error`: an answer `output` refuses, or a throw or
 * rejection of `derive`. An input that is `undefined`, `''` or `null` is `idle`. It throws for a `config` the schema
 * refuses, and for an origin that is not written as one, since those are mistakes of the test and not results.
 *
 * A synchronous `derive` gives the result and an asynchronous one a promise of it, so `await` it. The `fetch` `derive`
 * receives goes through the same origin policy as in a form (`origins` stands for `derivationOrigins`; the page's own origin
 * is reachable only where the test has one), then reaches the `fetch` you pass. It reaches no network of its own: a request
 * without one fails as a network failure.
 *
 * The result is cast to {@link DerivationRun}: `evaluateDerivation` cannot tell by type which of the two a registration
 * gives, and the conditional type reads it from the registration's `derive`, whose return type `defineDerivation` keeps.
 */
export function runDerivation<TRegistration extends AnyDerivationRegistration>(
	registration: TRegistration,
	options: RunDerivationOptions<TRegistration>,
): DerivationRun<TRegistration> {
	const config = safeParseStandardSchema(registration.schema, options.config);
	if (!config.success) {
		const problems = config.error.issues.map((issue) => `${pathText(issue.path) || '(config)'}: ${issue.message}`);
		throw new Error(`The config of derivation '${registration.$type}' is invalid. ${problems.join('; ')}`);
	}
	const signal = new AbortController().signal;
	return evaluateDerivation(
		registration,
		{ id: options.id ?? registration.$type, $type: registration.$type },
		{
			config: config.data,
			inputs: options.inputs,
			signal,
			fetch: derivationFetch(options.fetch ?? noFetch, {
				origins: normalizeOrigins(options.origins ?? []),
				signal,
			}),
		},
	) as DerivationRun<TRegistration>;
}
