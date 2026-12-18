import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { DerivationRegistration } from './types.js';

/**
 * Registers a derivation kind while preserving the types of its schemas.
 *
 * @remarks
 * `config` and `inputs` of `derive` are the outputs of `schema` and `input`, and `derive` returns the input of `output`,
 * so a wrong answer is a type error. Register the result with `createFormEngine({ derivations })`.
 */
export function defineDerivation<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TInput extends StandardSchemaV1,
	TOutput extends StandardSchemaV1,
>(
	registration: DerivationRegistration<TType, TSchema, TInput, TOutput>,
): DerivationRegistration<TType, TSchema, TInput, TOutput> {
	return registration;
}
