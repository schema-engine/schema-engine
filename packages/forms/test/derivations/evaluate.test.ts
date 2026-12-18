import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { evaluateDerivation } from '@/derivations/evaluate';
import { defineDerivation } from '@/derivations/define-derivation';
import { insuredSum, projection, yearsToRetirement } from './fixtures';

const run = (
	registration: Parameters<typeof evaluateDerivation>[0],
	inputs: Record<string, unknown>,
	config: unknown = {},
) =>
	evaluateDerivation(
		registration,
		{ id: 'd', $type: registration.$type },
		{ config, inputs, signal: new AbortController().signal, fetch: () => Promise.reject(new Error('offline')) },
	);

describe('evaluateDerivation', () => {
	test('a derivation whose inputs pass is ready with the answer in the same call', () => {
		expect(run(yearsToRetirement, { age: 40 }, { retirementAge: 65 })).toEqual({ status: 'ready', value: 25 });
	});

	test.each([undefined, '', null])(
		'an input of %j is absent, so the result is idle and derive never runs',
		(empty) => {
			let calls = 0;
			const counted = { ...yearsToRetirement, derive: () => (calls += 1) };
			expect(run(counted, { age: empty }, { retirementAge: 65 })).toEqual({ status: 'idle', reason: 'absent' });
			expect(calls).toBe(0);
		},
	);

	test('zero and false are present', () => {
		expect(run(yearsToRetirement, { age: 0 }, { retirementAge: 65 })).toEqual({ status: 'ready', value: 65 });
	});

	test('an input the input schema refuses is idle with reason invalid, holding paths and codes and no value', () => {
		const result = run(yearsToRetirement, { age: 'forty' }, { retirementAge: 65 });
		expect(result).toEqual({
			status: 'idle',
			reason: 'invalid',
			issues: [
				{
					type: 'inputMismatch',
					source: 'derivation',
					params: {
						derivation: 'd',
						derivationType: 'years-to-retirement',
						path: 'age',
						code: 'invalid_type',
					},
				},
			],
		});
		expect(JSON.stringify(result)).not.toContain('forty');
	});

	test('a throw of derive is an error with derivationFailed and the message of the Error', () => {
		const boom = {
			...insuredSum,
			derive: () => {
				throw new Error('rate table missing');
			},
		};
		expect(run(boom, { salary: 1, years: 1 })).toEqual({
			status: 'error',
			value: undefined,
			issues: [
				{
					type: 'derivationFailed',
					source: 'derivation',
					params: { derivation: 'd', derivationType: 'insured-sum' },
					message: 'rate table missing',
				},
			],
		});
	});

	test('a thrown value that is not an Error gives no message', () => {
		const throwing = {
			...insuredSum,
			derive: () => {
				throw { secret: 'value' };
			},
		};
		const result = run(throwing, { salary: 1, years: 1 });
		expect(result.status === 'error' && result.issues[0]?.message).toBeFalsy();
	});

	test('an answer the output schema refuses is an error with outputMismatch at the path inside the answer', () => {
		const wrong = { ...projection, derive: () => ({ monthly: 'x', peak: { capital: 1 } }) };
		const result = run(wrong, { salary: 1200 });
		expect(result).toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch', params: { path: 'monthly', code: 'invalid_type' } }],
		});
		expect(JSON.stringify(result)).not.toContain('"x"');
	});

	test('a derive that returns a promise is an error, and its rejection is not left unhandled', () => {
		const slow = { ...insuredSum, derive: () => Promise.reject(new Error('late')) };
		expect(run(slow, { salary: 1, years: 1 })).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', params: { reason: 'promise' } }],
		});
	});

	test('the output schema applies its transforms to the answer', () => {
		const doubled = defineDerivation({
			$type: 'doubled',
			metadata: { name: 'Doubled' },
			schema: z.strictObject({}),
			input: z.strictObject({ n: z.number() }),
			output: z.pipe(
				z.number(),
				z.transform((value) => value * 2),
			),
			derive: ({ inputs }) => inputs.n,
		});
		expect(run(doubled, { n: 4 })).toEqual({ status: 'ready', value: 8 });
	});

	test('derive receives the config, the inputs the input schema parsed, a signal and the fetch', () => {
		const seen: unknown[] = [];
		const spy = defineDerivation({
			$type: 'spy',
			metadata: { name: 'Spy' },
			schema: z.strictObject({ factor: z.number() }),
			input: z.strictObject({
				n: z.pipe(
					z.number(),
					z.transform((value) => value + 1),
				),
			}),
			output: z.number(),
			derive: (context) => {
				seen.push(context.config, context.inputs, context.signal instanceof AbortSignal, typeof context.fetch);
				return 1;
			},
		});
		run(spy, { n: 1 }, { factor: 3 });
		expect(seen).toEqual([{ factor: 3 }, { n: 2 }, true, 'function']);
	});
});
