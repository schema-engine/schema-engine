import * as z from 'zod/mini';
import { BaseStaticSchema, defineDerivation, type FormConfig, type FormFetch } from '@schema-engine/forms';

/** What a text field holds when it is a whole number: the input schema checks the text and hands `derive` the number. */
const wholeNumber = z.pipe(
	z.string().check(z.regex(/^\d{1,9}$/)),
	z.transform((text) => Number(text)),
);

/** Years from the age to the retirement age, never below zero. */
export const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left', description: 'Years from an age to the retirement age' },
	schema: z.strictObject({ retirementAge: z.number() }),
	input: z.strictObject({ age: wholeNumber }),
	output: z.number(),
	derive: ({ inputs, config }) => Math.max(0, config.retirementAge - inputs.age),
});

/** A share of the yearly salary for each year left. */
export const insuredSum = defineDerivation({
	$type: 'insured-sum',
	metadata: { name: 'Insured sum', description: 'A share of the yearly salary for each year left' },
	schema: z.strictObject({ share: z.number() }),
	input: z.strictObject({ salary: wholeNumber, years: z.number() }),
	output: z.number(),
	derive: ({ inputs, config }) => Math.round(inputs.salary * inputs.years * config.share),
});

/** The origin the fake projection server answers for, which the engine of a story lists in `derivationOrigins`. */
export const PROJECTION_ORIGIN = 'https://api.example.com';

/** An origin the engine does not list, for the story that shows a refused origin. */
export const UNLISTED_ORIGIN = 'https://unlisted.example.org';

/**
 * Asks the projection server for the monthly pension of an age and a salary.
 *
 * @remarks
 * `fetch` is the engine's, inside its origin policy, and rejects for a response that is not 2xx. `signal` ends the call when
 * the age or the salary changes, so an answer that is no longer wanted never shows.
 */
export const pensionProjection = defineDerivation({
	$type: 'pension-projection',
	metadata: { name: 'Pension projection', description: 'The monthly pension a server works out' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ age: wholeNumber, salary: wholeNumber }),
	output: z.strictObject({
		monthlyPension: z.number(),
		series: z.array(z.strictObject({ year: z.number(), capital: z.number() })),
	}),
	async: true,
	derive: async ({ inputs, config, fetch, signal }) => {
		const response = await fetch(config.url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(inputs),
			signal,
		});
		return response.json();
	},
});

/** One point of the projection: the capital expected in a year. */
export const PointSchema = z.strictObject({ year: z.number(), capital: z.number() });

/** A chart of the capital by year: `data` is what the projection answers, `emptyText` is shown until it does. */
export const CapitalChartSchema = z.extend(BaseStaticSchema, {
	$type: z.literal('capital-chart'),
	data: z.optional(z.array(PointSchema)),
	emptyText: z.optional(z.string()),
});

/** One number with a label; `value` is absent until the derivation it is bound to has an answer. */
export const FigureSchema = z.extend(BaseStaticSchema, {
	$type: z.literal('figure'),
	label: z.string(),
	value: z.optional(z.number()),
});

/** The width of a bar, as a percentage of the largest capital of the series. */
export const barWidth = (capital: number, series: readonly { capital: number }[]): number =>
	Math.round((capital / Math.max(1, ...series.map((point) => point.capital))) * 100);

/**
 * What the fake projection server answers: the monthly pension, and the capital at five points between the age and 65.
 *
 * @remarks The pension is the salary over the years left, spread over 480 months, and the capital grows by a tenth of the
 * salary each year, so each answer follows its inputs.
 */
export function projectionAnswer({ age, salary }: { age: number; salary: number }) {
	const left = Math.max(0, 65 - age);
	return {
		monthlyPension: Math.round((salary * left) / 480),
		series: [1, 2, 3, 4, 5].map((step) => {
			const years = Math.round((left * step) / 5);
			return { year: age + years, capital: Math.round(salary * 0.1 * years) };
		}),
	};
}

/** What the fake projection server answers with. */
export type ProjectionOutcome = 'ok' | 'server-error' | 'not-found' | 'offline';

/** What a story changes about the fake projection server, read at each request. */
export interface ProjectionControls {
	/** Milliseconds a request takes. */
	latency: number;
	outcome: ProjectionOutcome;
}

/** A fake projection server: a `fetch` that reaches no network, the controls of its answers and a count of its requests. */
export interface ProjectionApi {
	readonly fetch: FormFetch;
	readonly controls: ProjectionControls;
	/** How many requests it has received, aborted ones included, and how many of those were aborted before they were answered. */
	readonly requests: { count: number; aborted: number };
	/** Dispatches `request` each time it receives one and `aborted` each time one is given up, for a page that shows the counts. */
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

/**
 * A server that answers the projection request after `latency` milliseconds, or fails as `outcome` says, and gives up a request
 * whose signal aborts.
 *
 * @remarks The monthly pension is the salary over the years left, spread over 480 months, so the answer follows the inputs.
 */
export function createProjectionApi(initial: Partial<ProjectionControls> = {}): ProjectionApi {
	const controls: ProjectionControls = { latency: 200, outcome: 'ok', ...initial };
	const requests = { count: 0, aborted: 0 };
	const events = new EventTarget();
	const fetch: FormFetch = async (_input, init) => {
		requests.count += 1;
		events.dispatchEvent(new Event('request'));
		const { age, salary } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
			age: number;
			salary: number;
		};
		try {
			await pause(controls.latency, init?.signal);
		} catch (reason) {
			requests.aborted += 1;
			events.dispatchEvent(new Event('aborted'));
			throw reason;
		}
		if (controls.outcome === 'offline') throw new TypeError('Failed to fetch');
		if (controls.outcome === 'server-error') return new Response('', { status: 500 });
		if (controls.outcome === 'not-found') return new Response('', { status: 404 });
		return new Response(JSON.stringify(projectionAnswer({ age, salary })));
	};
	return { fetch, controls, requests, events };
}

/** What the form of {@link pensionQuoteConfig} lets a story change. */
export interface PensionQuoteOptions {
	/** The wait of the projection for quiet, in milliseconds. */
	debounce?: number;
	/** The origin the projection asks. */
	origin?: string;
	/** Whether three elements below the fields show the results: the insured sum, the monthly pension and a chart of the capital. */
	bound?: boolean;
}

/**
 * A pension quote: an age and a salary, two derivations that answer at once (the second reading the result of the first)
 * and one that asks a server for a projection.
 *
 * @remarks
 * Authored once for the Storybook stories of both renderers, so theirs cannot drift apart. The stories show the
 * results in the debugger, and with `bound` in three elements the renderer registers: a `figure` bound to the insured sum,
 * a `figure` bound to the `monthlyPension` of the projection and a `capital-chart` bound to its `series`.
 */
export function pensionQuoteConfig({
	debounce = 300,
	origin = PROJECTION_ORIGIN,
	bound = false,
}: PensionQuoteOptions = {}): FormConfig {
	return {
		id: 'pension-quote',
		title: 'Pension quote',
		steps: [
			{
				id: 'you',
				title: 'About you',
				elements: [
					{ $type: 'input', id: 'age', name: 'age', label: 'Your age', inputMode: 'numeric' },
					{ $type: 'input', id: 'salary', name: 'salary', label: 'Yearly salary', inputMode: 'numeric' },
					...(bound
						? [
								{
									$type: 'figure',
									id: 'insured',
									label: 'Insured sum',
									value: { $from: 'insured-sum' },
								},
								{
									$type: 'figure',
									id: 'monthly',
									label: 'Monthly pension',
									value: { $from: 'projection', path: 'monthlyPension' },
								},
								{
									$type: 'capital-chart',
									id: 'capital',
									data: { $from: 'projection', path: 'series' },
									emptyText: 'The projection appears once you have filled in your age and salary.',
								},
							]
						: []),
				],
			},
		],
		derivations: [
			{ $type: 'years-left', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
			{
				$type: 'insured-sum',
				id: 'insured-sum',
				share: 0.5,
				inputs: { salary: 'salary', years: { $from: 'years-left' } },
			},
			{
				$type: 'pension-projection',
				id: 'projection',
				url: `${origin}/pension/projection`,
				inputs: { age: 'age', salary: 'salary' },
				debounce,
			},
		],
	};
}

/**
 * A pension plan: the years a visitor will work, which follow from their age until they change them, and the sum that
 * would insure, which they cannot change.
 *
 * @remarks
 * Both fields bind their `defaultValue` to a derivation, so both are part of what is submitted. `years` is the user's
 * once they edit it; `insured` is read-only, so it always follows its derivation, which reads the `years` field. Authored
 * once for the Storybook stories of both renderers.
 */
export function pensionPlanConfig(): FormConfig {
	return {
		id: 'pension-plan',
		title: 'Pension plan',
		steps: [
			{
				id: 'plan',
				title: 'Your plan',
				elements: [
					{
						$type: 'input',
						id: 'age',
						name: 'age',
						label: 'Your age',
						inputMode: 'numeric',
						defaultValue: '45',
					},
					{
						$type: 'input',
						id: 'salary',
						name: 'salary',
						label: 'Yearly salary',
						inputMode: 'numeric',
						defaultValue: '40000',
					},
					{
						$type: 'number',
						id: 'years',
						name: 'years',
						label: 'Years to work',
						defaultValue: { $from: 'years-left' },
					},
					{
						$type: 'number',
						id: 'insured',
						name: 'insured',
						label: 'Insured sum',
						readOnly: true,
						defaultValue: { $from: 'insured-sum' },
					},
					{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
				],
			},
		],
		derivations: [
			{ $type: 'years-left', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
			{ $type: 'insured-sum', id: 'insured-sum', share: 0.5, inputs: { salary: 'salary', years: 'years' } },
		],
	};
}
