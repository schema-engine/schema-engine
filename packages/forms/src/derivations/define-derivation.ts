import type { StandardSchemaV1 } from '@standard-schema/spec';
import { engineSupport } from './engine-support.js';
import { derivationSupport, type SupportedDerivation } from './support.js';
import type { DerivationRegistration } from './types.js';

type Answer<TOutput extends StandardSchemaV1> = StandardSchemaV1.InferInput<TOutput>;

/**
 * Registers a derivation kind while preserving the types of its schemas.
 *
 * @remarks
 * `config` and `inputs` of `derive` are the outputs of `schema` and `input`, and `derive` returns the input of `output`,
 * so a wrong answer is a type error. A derivation that answers over time says `async: true` and `derive` returns a
 * promise of the answer; the declaration and the return type are checked against each other. Register the result with
 * `createFormEngine({ derivations })`. It is a copy of `registration` that carries what the engine parses, checks and runs
 * derivations with, which is why the engine takes no other object: an application without derivations does not bundle
 * that code.
 */
export function defineDerivation<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TInput extends StandardSchemaV1,
	TOutput extends StandardSchemaV1,
	TAnswer extends Answer<TOutput> = Answer<TOutput>,
>(
	registration: DerivationRegistration<TType, TSchema, TInput, TOutput, TAnswer> & { readonly async?: false },
): DerivationRegistration<TType, TSchema, TInput, TOutput, TAnswer> & { readonly async?: false } & SupportedDerivation;
export function defineDerivation<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TInput extends StandardSchemaV1,
	TOutput extends StandardSchemaV1,
	TAnswer extends Promise<Answer<TOutput>> = Promise<Answer<TOutput>>,
>(
	registration: DerivationRegistration<TType, TSchema, TInput, TOutput, TAnswer> & { readonly async: true },
): DerivationRegistration<TType, TSchema, TInput, TOutput, TAnswer> & { readonly async: true } & SupportedDerivation;
export function defineDerivation(
	registration: DerivationRegistration<string, StandardSchemaV1, StandardSchemaV1, StandardSchemaV1, unknown>,
): DerivationRegistration<string, StandardSchemaV1, StandardSchemaV1, StandardSchemaV1, unknown> & SupportedDerivation {
	return { ...registration, [derivationSupport]: engineSupport };
}
