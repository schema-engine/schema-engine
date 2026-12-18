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
