import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';

/** An option of a choice, as a select takes it: the value the form holds when it is chosen, and its label. */
const OptionSchema = z.strictObject({ value: z.string(), label: z.string() });

/** The breeds of each animal, which the first derivation looks up and the server below answers from. */
export const BREEDS = {
	dog: [
		{ value: 'labrador', label: 'Labrador' },
		{ value: 'pug', label: 'Pug' },
	],
	cat: [
		{ value: 'siamese', label: 'Siamese' },
		{ value: 'persian', label: 'Persian' },
	],
} as const;

/**
 * The breeds of an animal, looked up in a table. It answers at once, so a select bound to it shows the new breeds
 * in the render that changed the animal.
 *
 * @remarks
 * `output` is the list the select takes as its `options`: an answer that is not a list of options is an `error`
 * result of the derivation, never a select that fails to render.
 */
export const breedsOf = defineDerivation({
	$type: 'breeds-of',
	metadata: { name: 'Breeds of an animal', description: 'The breeds an animal has, from a table' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(OptionSchema),
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

/**
 * The same breeds, asked of a server. It answers with a promise, so the engine holds it as `pending` while the
 * request is on its way, keeps the last list while a new one is asked, and drops the answer of a request that the
 * next animal overtook.
 *
 * @remarks
 * `fetch` is the engine's, inside its origin policy: it rejects for an origin `derivationOrigins` does not list
 * and for a response that is not 2xx, so `derive` never checks the status. The failure is an `error` result with
 * no text of the engine; what a visitor reads about it is the form's to word.
 */
export const fetchedBreeds = defineDerivation({
	$type: 'fetched-breeds',
	metadata: { name: 'Breeds from a server', description: 'The breeds an animal has, asked of a server' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(OptionSchema),
	async: true,
	derive: async ({ inputs, config, fetch, signal }) => {
		const response = await fetch(`${config.url}?animal=${inputs.animal}`, { signal });
		return response.json();
	},
});

/**
 * The options the form itself writes for each value of a field: `lists` holds them in the entry of the derivation,
 * and `key` is the field they follow. It is how a form declares dependent options in plain JSON.
 *
 * @remarks
 * The engine ships no such derivation: it is a few lines of the app, which registers it once for every form. `key`
 * takes a number as well as a text, since the value of an option may be either, and a value with no list of its own
 * gives no option.
 */
export const optionsBy = defineDerivation({
	$type: 'options-by',
	metadata: { name: 'Options by a value', description: 'The options the form writes for the value of a field' },
	schema: z.strictObject({ lists: z.record(z.string(), z.array(OptionSchema)) }),
	input: z.strictObject({ key: z.union([z.string(), z.number()]) }),
	output: z.array(OptionSchema),
	derive: ({ inputs, config }) => config.lists[inputs.key] ?? [],
});
