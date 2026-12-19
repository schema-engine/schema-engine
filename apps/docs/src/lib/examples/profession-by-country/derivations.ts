import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';

/** An option of a choice, as a select takes it: the value the form holds when it is chosen, and its label. */
const OptionSchema = z.strictObject({ value: z.string(), label: z.string() });

/** The professions the catalogue lists for a country, by edition: what the server below answers from. */
export const PROFESSIONS = {
	'2025': {
		nl: [
			{ value: 'baker', label: 'Baker' },
			{ value: 'tailor', label: 'Tailor' },
		],
		de: [
			{ value: 'butcher', label: 'Butcher' },
			{ value: 'tailor', label: 'Tailor' },
		],
	},
	'2026': {
		nl: [
			{ value: 'baker', label: 'Baker' },
			{ value: 'developer', label: 'Developer' },
		],
		de: [
			{ value: 'butcher', label: 'Butcher' },
			{ value: 'developer', label: 'Developer' },
		],
	},
} as const;

/** The languages of each country, which the server below answers from. */
export const LANGUAGES = {
	nl: [
		{ value: 'nl', label: 'Dutch' },
		{ value: 'en', label: 'English' },
	],
	de: [
		{ value: 'de', label: 'German' },
		{ value: 'en', label: 'English' },
	],
} as const;

/**
 * The professions the catalogue of an edition lists for a country, asked of a server. The list the visitor sees
 * follows the edition too, so choosing another edition refreshes it, and a profession the new edition no longer
 * lists is not dropped.
 *
 * @remarks
 * `fetch` is the engine's, inside its origin policy: it rejects for an origin `derivationOrigins` does not list
 * and for a response that is not 2xx, so `derive` never checks the status. `signal` ends the request when the
 * country or the edition changes, so an answer nobody wants any more never arrives.
 */
export const professionsOf = defineDerivation({
	$type: 'professions-of',
	metadata: { name: 'Professions of a country', description: 'The professions the catalogue lists for a country' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ country: z.enum(['nl', 'de']), edition: z.enum(['2025', '2026']) }),
	output: z.array(OptionSchema),
	async: true,
	derive: async ({ inputs, config, fetch, signal }) => {
		const response = await fetch(`${config.url}?country=${inputs.country}&edition=${inputs.edition}`, { signal });
		return response.json();
	},
});

/** The languages spoken in a country, asked of a server, for a select that takes several. */
export const languagesOf = defineDerivation({
	$type: 'languages-of',
	metadata: { name: 'Languages of a country', description: 'The languages spoken in a country' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ country: z.enum(['nl', 'de']) }),
	output: z.array(OptionSchema),
	async: true,
	derive: async ({ inputs, config, fetch, signal }) => {
		const response = await fetch(`${config.url}?country=${inputs.country}`, { signal });
		return response.json();
	},
});
