import { expectTypeOf } from 'vitest';
import * as z from 'zod/mini';
import {
	defineDerivation,
	type DerivationRegistration,
	type DerivedResult,
	type FormFetch,
} from '@schema-engine/forms';
import { runDerivation } from '@schema-engine/forms/testing';

const schema = z.strictObject({ rate: z.number() });
const input = z.strictObject({ n: z.number() });
const output = z.number();

/** A derivation that answers at once is declared as nothing, and `derive` returns the answer. */
const sync = defineDerivation({
	$type: 'sync',
	metadata: { name: 'Sync' },
	schema,
	input,
	output,
	derive: ({ inputs, config }) => inputs.n * config.rate,
});

/** One that answers over time says `async: true`, and `derive` returns a promise of the answer. */
const over = defineDerivation({
	$type: 'over',
	metadata: { name: 'Over' },
	schema,
	input,
	output,
	async: true,
	derive: async ({ inputs, config }) => inputs.n * config.rate,
});

expectTypeOf(sync.async).toEqualTypeOf<false | undefined>();
expectTypeOf(over.async).toEqualTypeOf<true>();
expectTypeOf(runDerivation(sync, { config: { rate: 2 }, inputs: { n: 1 } })).toEqualTypeOf<DerivedResult>();
expectTypeOf(runDerivation(over, { config: { rate: 2 }, inputs: { n: 1 } })).toEqualTypeOf<Promise<DerivedResult>>();

// @ts-expect-error `async: true` needs a `derive` that returns a promise.
defineDerivation({
	$type: 'late-answer',
	metadata: { name: 'Late' },
	schema,
	input,
	output,
	async: true,
	derive: ({ inputs }) => inputs.n,
});

// @ts-expect-error A `derive` that returns a promise needs `async: true`.
defineDerivation({
	$type: 'undeclared',
	metadata: { name: 'Undeclared' },
	schema,
	input,
	output,
	derive: async ({ inputs }) => inputs.n,
});

defineDerivation({
	$type: 'wrong-answer',
	metadata: { name: 'Wrong' },
	schema,
	input,
	output,
	async: true,
	// @ts-expect-error The promise must hold what `output` accepts.
	derive: async () => 'text',
});

/** The four type arguments `defineDerivation` took before it had a fifth still compile, with a synchronous `derive`. */
const explicit = defineDerivation<'explicit', typeof schema, typeof input, typeof output>({
	$type: 'explicit',
	metadata: { name: 'Explicit' },
	schema,
	input,
	output,
	derive: ({ inputs }) => inputs.n,
});
expectTypeOf(explicit.$type).toEqualTypeOf<'explicit'>();

/** `DerivationRegistration` with four type arguments keeps its synchronous answer type. */
type Four = DerivationRegistration<'four', typeof schema, typeof input, typeof output>;
expectTypeOf<ReturnType<Four['derive']>>().toEqualTypeOf<number>();

const received: FormFetch = (resource, options) => fetch(resource, options);
void received;
