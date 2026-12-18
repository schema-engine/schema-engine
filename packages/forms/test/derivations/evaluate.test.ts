import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { evaluateDerivation } from '@/derivations/evaluate';
import { DerivationRequestError } from '@/derivations/origin-fetch';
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

	test('a thrown value that is not an Error gives no message', async () => {
		const throwing = {
			...insuredSum,
			derive: () => {
				throw { secret: 'value' };
			},
		};
		const result = await run(throwing, { salary: 1, years: 1 });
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

	test('a derive that returns a promise gives a promise of the result, and nothing before it settles', async () => {
		const slow = { ...insuredSum, derive: () => Promise.resolve(3) };
		const answer = run(slow, { salary: 1, years: 1 });
		expect(answer).toBeInstanceOf(Promise);
		await expect(answer).resolves.toEqual({ status: 'ready', value: 3 });
	});

	test('the answer of a promise goes through the output schema as a sync one does', async () => {
		const wrong = { ...projection, derive: () => Promise.resolve({ monthly: 'x', peak: { capital: 1 } }) };
		await expect(run(wrong, { salary: 1200 })).resolves.toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch', params: { path: 'monthly', code: 'invalid_type' } }],
		});
	});

	test('a rejection is an error with derivationFailed carrying the message the Error had, and is reported to onThrow', async () => {
		const failed = { ...insuredSum, derive: () => Promise.reject(new Error('late')) };
		const thrown: unknown[] = [];
		const answer = evaluateDerivation(
			failed,
			{ id: 'd', $type: 'insured-sum' },
			{
				config: {},
				inputs: { salary: 1, years: 1 },
				signal: new AbortController().signal,
				fetch: () => Promise.reject(new Error('offline')),
				onThrow: (error) => thrown.push(error),
			},
		);
		await expect(answer).resolves.toEqual({
			status: 'error',
			value: undefined,
			issues: [
				{
					type: 'derivationFailed',
					source: 'derivation',
					params: { derivation: 'd', derivationType: 'insured-sum' },
					message: 'late',
				},
			],
		});
		expect(thrown).toEqual([new Error('late')]);
	});

	test.each([
		[
			'an origin',
			new DerivationRequestError('origin', { origin: 'https://evil.example.com' }),
			'originRefused',
			{ reason: 'origin', origin: 'https://evil.example.com' },
		],
		[
			'an origin that could not be resolved',
			new DerivationRequestError('origin'),
			'originRefused',
			{ reason: 'origin' },
		],
		['a redirect', new DerivationRequestError('redirect'), 'originRefused', { reason: 'redirect' }],
		[
			'a status',
			new DerivationRequestError('status', { status: 404 }),
			'derivationFailed',
			{ reason: 'status', status: 404 },
		],
		['a network failure', new DerivationRequestError('network'), 'derivationFailed', { reason: 'network' }],
	])(
		'a request refused for %s is worded by its params and no text of the engine, thrown or rejected',
		async (_name, error, type, params) => {
			const rejecting = { ...insuredSum, derive: () => Promise.reject(error) };
			const throwing = {
				...insuredSum,
				derive: () => {
					throw error;
				},
			};
			for (const result of [
				await run(rejecting, { salary: 1, years: 1 }),
				run(throwing, { salary: 1, years: 1 }),
			]) {
				expect(result).toEqual({
					status: 'error',
					value: undefined,
					issues: [
						{
							type,
							source: 'derivation',
							params: { derivation: 'd', derivationType: 'insured-sum', ...params },
						},
					],
				});
			}
		},
	);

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
		void run(spy, { n: 1 }, { factor: 3 });
		expect(seen).toEqual([{ factor: 3 }, { n: 2 }, true, 'function']);
	});
});
