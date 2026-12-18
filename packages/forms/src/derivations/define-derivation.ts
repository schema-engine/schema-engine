import type { StandardSchemaV1 } from '@standard-schema/spec';
import { engineSupport } from './engine-support.js';
import { derivationSupport, type SupportedDerivation } from './support.js';
import type { DerivationAnswer, DerivationRegistration } from './types.js';

/**
 * Registers a derivation kind while preserving the types of its schemas.
 *
 * @remarks
 * `config` and `inputs` of `derive` are the outputs of `schema` and `input`, and `derive` returns the input of `output`
 * or a promise of it, so a wrong answer is a type error. Register the result with `createFormEngine({ derivations })`. It is a copy of
 * `registration` that carries what the engine parses, checks and runs derivations with, which is why the engine takes
 * no other object: an application without derivations does not bundle that code.
 */
export function defineDerivation<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TInput extends StandardSchemaV1,
	TOutput extends StandardSchemaV1,
	TAnswer extends DerivationAnswer<TOutput>,
>(
	registration: DerivationRegistration<TType, TSchema, TInput, TOutput, TAnswer>,
): DerivationRegistration<TType, TSchema, TInput, TOutput, TAnswer> & SupportedDerivation {
	return { ...registration, [derivationSupport]: engineSupport };
}
