import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';

/**
 * What a text field holds when it is a whole number: the input schema checks the text and hands `derive` the number.
 *
 * @remarks Text such as `4a` is not an error of the form: the derivation is `idle` and says its input is invalid.
 */
const wholeNumber = z.pipe(
	z.string().check(z.regex(/^\d{1,9}$/)),
	z.transform((text) => Number(text)),
);

/**
 * How many years are left until the retirement age. Sync and pure, so the engine reuses its result until the age
 * changes.
 *
 * @remarks
 * `schema` checks the keys an entry of the form writes beside its `id` and `inputs`, `input` checks what the engine
 * reads from the fields, and `output` checks what `derive` returns. A bad answer is an `error` result, never a throw
 * into the page.
 */
export const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left', description: 'Years from an age to the retirement age' },
	schema: z.strictObject({ retirementAge: z.number() }),
	input: z.strictObject({ age: wholeNumber }),
	output: z.number(),
	derive: ({ inputs, config }) => Math.max(0, config.retirementAge - inputs.age),
});

/** The sum a pension would insure: a share of the salary for each year left. */
export const insuredSum = defineDerivation({
	$type: 'insured-sum',
	metadata: { name: 'Insured sum', description: 'A share of the yearly salary for each year left' },
	schema: z.strictObject({ share: z.number() }),
	input: z.strictObject({ salary: wholeNumber, years: z.number() }),
	output: z.number(),
	derive: ({ inputs, config }) => Math.round(inputs.salary * inputs.years * config.share),
});

/**
 * The monthly pension a server works out for an age and a salary, and the capital it expects to have built up at five
 * points on the way. It answers with a promise, so the engine holds it as `pending` while the request is on its way and
 * keeps the answer for the inputs it was asked.
 *
 * @remarks
 * `fetch` is the engine's, inside its origin policy: it rejects for an origin `derivationOrigins` does not list, and
 * for a response that is not 2xx, so `derive` never checks the status. It also ends the request when the age or the
 * salary changes, so an answer nobody wants any more never arrives, whether or not `derive` passes `signal` on. Pass
 * `signal` to anything else `derive` awaits, so that it stops too.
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
