import * as z from 'zod/mini';
import { defineDerivation, type FormConfig } from '@schema-engine/forms';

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

/**
 * A pension quote: an age and a salary, and two derivations, the second reading the result of the first.
 *
 * @remarks
 * Authored once for the Storybook stories of both renderers, so theirs cannot drift apart. Binding a result to a field
 * is not available yet, so the stories show the results in the debugger.
 */
export const pensionQuote: FormConfig = {
	id: 'pension-quote',
	title: 'Pension quote',
	steps: [
		{
			id: 'you',
			title: 'About you',
			elements: [
				{ $type: 'input', id: 'age', name: 'age', label: 'Your age', inputMode: 'numeric' },
				{ $type: 'input', id: 'salary', name: 'salary', label: 'Yearly salary', inputMode: 'numeric' },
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
	],
};
