import type { StandardSchemaV1 } from '@standard-schema/spec';
import { safeParseStandardSchema } from '@schema-engine/registry';
import { evaluateDerivation, pathText } from '../derivations/evaluate.js';
import type { AnyDerivationRegistration, DerivedResult } from '../derivations/types.js';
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
}

const noFetch: FormFetch = () => Promise.reject(new Error('runDerivation was given no fetch'));

/**
 * Runs a derivation registration the way the engine does and returns the result it would hold.
 *
 * @remarks
 * Checks `config` with the registration's `schema`, then runs `input`, `derive` and `output` through the same function the
 * form runtime uses, so a test fails exactly where a form would show `error`: an answer `output` refuses, a throw, or a
 * promise. An input that is `undefined`, `''` or `null` is `idle`. It throws for a `config` the schema refuses, since that is a
 * mistake of the test and not a result. It reaches no network of its own: the `fetch` it gives `derive` is the one you pass, and a request without one rejects.
 */
export function runDerivation<TRegistration extends AnyDerivationRegistration>(
	registration: TRegistration,
	options: RunDerivationOptions<TRegistration>,
): DerivedResult {
	const config = safeParseStandardSchema(registration.schema, options.config);
	if (!config.success) {
		const problems = config.error.issues.map((issue) => `${pathText(issue.path) || '(config)'}: ${issue.message}`);
		throw new Error(`The config of derivation '${registration.$type}' is invalid. ${problems.join('; ')}`);
	}
	return evaluateDerivation(
		registration,
		{ id: options.id ?? registration.$type, $type: registration.$type },
		{
			config: config.data,
			inputs: options.inputs,
			signal: new AbortController().signal,
			fetch: options.fetch ?? noFetch,
		},
	);
}
