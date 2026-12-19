import * as z from 'zod/mini';
import { defineDerivation, type FormConfig, type FormFetch } from '@schema-engine/forms';

/** An option of a choice, as a select takes it. */
const OptionSchema = z.strictObject({ value: z.string(), label: z.string() });

/** The origin the fake options server answers for, which the engine of a story lists in `derivationOrigins`. */
export const OPTIONS_ORIGIN = 'https://api.example.com';

/** The breeds of each animal, which the lookup table and the fake server both answer from. */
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

/** The professions of each country in each edition of the catalogue. */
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

/** The languages of each country. */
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

/** The breeds of an animal, looked up in a table: ready in the render that read the animal. */
export const breedsOf = defineDerivation({
	$type: 'breeds-of',
	metadata: { name: 'Breeds of an animal', description: 'The breeds of an animal, from a table' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(OptionSchema),
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

/** The breeds of an animal, asked of a server. */
export const fetchedBreeds = defineDerivation({
	$type: 'fetched-breeds',
	metadata: { name: 'Breeds of an animal from a server', description: 'The breeds of an animal a server lists' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(OptionSchema),
	async: true,
	derive: async ({ inputs, config, fetch, signal }) => {
		const response = await fetch(`${config.url}?animal=${inputs.animal}`, { signal });
		return response.json();
	},
});

/** The options the form writes for each value of a field, which a form declares dependent options with in plain JSON. */
export const optionsBy = defineDerivation({
	$type: 'options-by',
	metadata: { name: 'Options by a value', description: 'The options the form writes for the value of a field' },
	schema: z.strictObject({ lists: z.record(z.string(), z.array(OptionSchema)) }),
	input: z.strictObject({ key: z.union([z.string(), z.number()]) }),
	output: z.array(OptionSchema),
	derive: ({ inputs, config }) => config.lists[inputs.key] ?? [],
});

/** The derivation of each source of breeds, as the form lists it. */
const breedSources = {
	table: { $type: 'breeds-of', id: 'breeds-of', inputs: { animal: 'animal' } },
	server: {
		$type: 'fetched-breeds',
		id: 'fetched-breeds',
		url: `${OPTIONS_ORIGIN}/breeds`,
		inputs: { animal: 'animal' },
	},
	written: { $type: 'options-by', id: 'breeds-by-animal', lists: BREEDS, inputs: { key: 'animal' } },
} as const;

/** The professions of a country in an edition of the catalogue, asked of a server. */
export const professionsOf = defineDerivation({
	$type: 'professions-of',
	metadata: { name: 'Professions of a country', description: 'The professions a catalogue lists for a country' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ country: z.enum(['nl', 'de']), edition: z.enum(['2025', '2026']) }),
	output: z.array(OptionSchema),
	async: true,
	derive: async ({ inputs, config, fetch, signal }) => {
		const response = await fetch(`${config.url}?country=${inputs.country}&edition=${inputs.edition}`, { signal });
		return response.json();
	},
});

/** The languages spoken in a country, asked of a server. */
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

/** What the fake options server does with a request. */
export type OptionsOutcome = 'ok' | 'server-error' | 'offline';

/** What a story changes about the fake options server, read at each request. */
export interface OptionsControls {
	/** Milliseconds a request takes. */
	latency: number;
	outcome: OptionsOutcome;
}

/** A fake options server: a `fetch` that reaches no network, the controls of its answers and a count of its requests. */
export interface OptionsApi {
	readonly fetch: FormFetch;
	readonly controls: OptionsControls;
	/** How many requests it has received and how many of those were given up before they were answered. */
	readonly requests: { count: number; aborted: number };
	/** Dispatches `request` each time it receives one and `aborted` each time one is given up. */
	readonly events: EventTarget;
}

const pause = (milliseconds: number, signal: AbortSignal | null | undefined): Promise<void> =>
	new Promise((resolve, reject) => {
		const timer = setTimeout(resolve, milliseconds);
		signal?.addEventListener(
			'abort',
			() => {
				clearTimeout(timer);
				reject(signal.reason);
			},
			{ once: true },
		);
	});

/** What the server lists for a request, by its path and query. */
function listFor(url: URL): readonly unknown[] {
	const params = url.searchParams;
	if (url.pathname.endsWith('/breeds')) return BREEDS[params.get('animal') as keyof typeof BREEDS] ?? [];
	const country = params.get('country') as 'nl' | 'de';
	if (url.pathname.endsWith('/professions')) {
		return PROFESSIONS[params.get('edition') as keyof typeof PROFESSIONS]?.[country] ?? [];
	}
	return LANGUAGES[country] ?? [];
}

/** A server that answers a list after `latency` milliseconds, or fails as `outcome` says, and gives up a request whose signal aborts. */
export function createOptionsApi(initial: Partial<OptionsControls> = {}): OptionsApi {
	const controls: OptionsControls = { latency: 200, outcome: 'ok', ...initial };
	const requests = { count: 0, aborted: 0 };
	const events = new EventTarget();
	const fetch: FormFetch = async (input, init) => {
		requests.count += 1;
		events.dispatchEvent(new Event('request'));
		try {
			await pause(controls.latency, init?.signal);
		} catch (reason) {
			requests.aborted += 1;
			events.dispatchEvent(new Event('aborted'));
			throw reason;
		}
		if (controls.outcome === 'offline') throw new TypeError('Failed to fetch');
		if (controls.outcome === 'server-error') return new Response('', { status: 500 });
		return new Response(JSON.stringify(listFor(new URL(String(input)))));
	};
	return { fetch, controls, requests, events };
}

const animalSelect = {
	$type: 'select',
	id: 'animal',
	name: 'animal',
	label: 'Animal',
	options: [
		{ value: 'dog', label: 'Dog' },
		{ value: 'cat', label: 'Cat' },
	],
} as const;

/**
 * An animal and its breed, whose options are a derivation of the animal: looked up in a table, asked of a server, or
 * picked from the lists the form writes.
 *
 * @remarks
 * Authored once for the stories of both renderers, so theirs cannot drift apart. The select is the same element in each
 * version, and only the derivation it reads differs.
 */
export function animalBreedConfig(source: keyof typeof breedSources): FormConfig {
	const derivation = breedSources[source];
	return {
		id: `breeds-${source}`,
		title: 'Your pet',
		steps: [
			{
				id: 'pet',
				title: 'Your pet',
				elements: [
					animalSelect,
					{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: derivation.id } },
					{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
				],
			},
		],
		derivations: [derivation],
	};
}

/** A profile saved earlier, which the restored form starts from. */
export const SAVED_PROFILE = { country: 'nl', edition: '2025', profession: 'tailor', languages: ['nl', 'en'] };

/**
 * A country, the edition of the catalogue, a profession and the languages the person speaks. The options of the last two are
 * results of asynchronous derivations that ask a server, the languages ones to a select that takes several.
 *
 * @remarks Authored once for the stories of both renderers, so theirs cannot drift apart.
 */
export function professionProfileConfig(): FormConfig {
	return {
		id: 'profile',
		title: 'Your profile',
		steps: [
			{
				id: 'about',
				title: 'About you',
				elements: [
					{
						$type: 'select',
						id: 'country',
						name: 'country',
						label: 'Country',
						options: [
							{ value: 'nl', label: 'Netherlands' },
							{ value: 'de', label: 'Germany' },
						],
					},
					{
						$type: 'select',
						id: 'edition',
						name: 'edition',
						label: 'List edition',
						options: [
							{ value: '2025', label: '2025' },
							{ value: '2026', label: '2026' },
						],
					},
					{
						$type: 'select',
						id: 'profession',
						name: 'profession',
						label: 'Profession',
						options: { $from: 'professions' },
					},
					{
						$type: 'select',
						id: 'languages',
						name: 'languages',
						label: 'Languages',
						multiple: true,
						options: { $from: 'languages' },
					},
					{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
				],
			},
		],
		derivations: [
			{
				$type: 'professions-of',
				id: 'professions',
				url: `${OPTIONS_ORIGIN}/professions`,
				inputs: { country: 'country', edition: 'edition' },
			},
			{
				$type: 'languages-of',
				id: 'languages',
				url: `${OPTIONS_ORIGIN}/languages`,
				inputs: { country: 'country' },
			},
		],
	};
}
