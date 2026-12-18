import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';

/** Sync and pure: retirement age minus age, never below zero. */
export const yearsToRetirement = defineDerivation({
	$type: 'years-to-retirement',
	metadata: { name: 'Years to retirement', description: 'Retirement age minus age' },
	schema: z.strictObject({ retirementAge: z.number() }),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs, config }) => Math.max(0, config.retirementAge - inputs.age),
});

/** Sync: the insured sum is the salary for each year left, times a cover rate. */
export const insuredSum = defineDerivation({
	$type: 'insured-sum',
	metadata: { name: 'Insured sum' },
	schema: z.strictObject({ rate: z.optional(z.number()) }),
	input: z.strictObject({ salary: z.number(), years: z.number() }),
	output: z.number(),
	derive: ({ inputs, config }) => inputs.salary * inputs.years * (config.rate ?? 1),
});

/** An object answer, for `path` references. */
export const projection = defineDerivation({
	$type: 'projection',
	metadata: { name: 'Projection' },
	schema: z.strictObject({}),
	input: z.strictObject({ salary: z.number() }),
	output: z.strictObject({ monthly: z.number(), peak: z.strictObject({ capital: z.number() }) }),
	derive: ({ inputs }) => ({ monthly: inputs.salary / 12, peak: { capital: inputs.salary * 10 } }),
});

/** Async: asks a server for the monthly pension over age and salary, and passes the signal on. */
export const pensionProjection = defineDerivation({
	$type: 'pension-projection',
	metadata: { name: 'Pension projection', description: 'The monthly pension a server computes' },
	schema: z.strictObject({ url: z.string() }),
	input: z.strictObject({ age: z.number(), salary: z.number() }),
	output: z.strictObject({ monthlyPension: z.number() }),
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
