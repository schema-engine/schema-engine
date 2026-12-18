import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';

/** The synchronous derivation of {@link boundServerForm}: the word, upper-cased. */
export const boundServerShout = defineDerivation({
	$type: 'shout',
	metadata: { name: 'Shout' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.string(),
	derive: ({ inputs }) => inputs.word.toUpperCase(),
});

/** The asynchronous derivation of {@link boundServerForm}, which never answers. */
export const boundServerSlow = defineDerivation({
	$type: 'slow-echo',
	metadata: { name: 'Slow echo' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.string(),
	async: true,
	derive: () => new Promise<string>(() => undefined),
});

/**
 * What a renderer prints for a bound element on the server, as one expectation for every renderer.
 *
 * @remarks
 * The form has a field `word` that starts as `abc`, so a synchronous derivation of it answers `ABC` while an
 * asynchronous one is `idle` with reason `unmounted`, as `getDerived` answers on a runtime that is not mounted.
 * A renderer's test renders `elements` with a readout that prints `status`, `reason` and the text, and compares.
 */
export const boundServerCases = [
	{ id: 'sync', reference: { $from: 'loud' }, status: 'ready', reason: undefined, text: 'ABC' },
	{ id: 'async', reference: { $from: 'slow' }, status: 'idle', reason: 'unmounted', text: '' },
] as const;

/** A form document for the {@link boundServerCases}: each case is a `readout` element bound at `text`. */
export function boundServerForm(id: string): Record<string, unknown> {
	return {
		id,
		derivations: [
			{ $type: 'shout', id: 'loud', inputs: { word: 'word' } },
			{ $type: 'slow-echo', id: 'slow', inputs: { word: 'word' } },
		],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
					...boundServerCases.map(({ id: caseId, reference }) => ({
						$type: 'readout',
						id: caseId,
						text: reference,
					})),
				],
			},
		],
	};
}
