import { describe, expect, expectTypeOf, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormRuntime } from '@/runtime';
import { runDerivation } from '@/testing';
import { engine as documentEngine } from '../derivations/document-engine';
import { insuredSum, pensionProjection, yearsToRetirement } from '../derivations/fixtures';
import type { DerivedResult } from '@/derivations/types';

describe('runDerivation', () => {
	test('runs a registration over inputs and gives the ready value', () => {
		expect(runDerivation(yearsToRetirement, { config: { retirementAge: 65 }, inputs: { age: 40 } })).toEqual({
			status: 'ready',
			value: 25,
		});
	});

	test('gives idle absent for an input that is empty, and idle invalid for one the input schema refuses', () => {
		expect(runDerivation(yearsToRetirement, { config: { retirementAge: 65 }, inputs: { age: '' } })).toEqual({
			status: 'idle',
			reason: 'absent',
		});
		expect(
			runDerivation(yearsToRetirement, { config: { retirementAge: 65 }, inputs: { age: 'old' } }),
		).toMatchObject({
			status: 'idle',
			reason: 'invalid',
			issues: [{ type: 'inputMismatch', params: { path: 'age' } }],
		});
	});

	test('gives error for an answer the output schema refuses, and for a derive that throws', () => {
		const wrong = defineDerivation({
			...yearsToRetirement,
			output: z.number().check(z.gte(0)),
			derive: () => -1,
		});
		expect(runDerivation(wrong, { config: { retirementAge: 65 }, inputs: { age: 40 } })).toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch' }],
		});
		const throwing = defineDerivation({
			...yearsToRetirement,
			derive: () => {
				throw new Error('no');
			},
		});
		expect(runDerivation(throwing, { config: { retirementAge: 65 }, inputs: { age: 40 } })).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', message: 'no' }],
		});
	});

	test('hands the registration the config the schema parsed', () => {
		const seen: unknown[] = [];
		const reading = defineDerivation({
			...insuredSum,
			derive: ({ config }) => {
				seen.push(config);
				return 1;
			},
		});
		runDerivation(reading, { config: {}, inputs: { salary: 1, years: 2 } });
		expect(seen).toEqual([{}]);
	});

	test('refuses a request when it was given no fetch, and so reaches no network', async () => {
		let request: Promise<unknown> | undefined;
		const reading = defineDerivation({
			...insuredSum,
			derive: ({ fetch }) => {
				request = fetch('https://example.test/rates');
				return 1;
			},
		});
		runDerivation(reading, { config: {}, inputs: { salary: 1, years: 2 }, origins: ['https://example.test'] });
		await expect(request).rejects.toMatchObject({ failure: 'network' });
	});

	test('names the id it was given in the issues, as the form runtime names the id of the entry', () => {
		const failing = defineDerivation({
			...insuredSum,
			derive: () => {
				throw new Error('no');
			},
		});
		const result = runDerivation(failing, { config: {}, inputs: { salary: 1, years: 2 }, id: 'sum' });
		expect(result).toMatchObject({ issues: [{ params: { derivation: 'sum', derivationType: 'insured-sum' } }] });
	});

	test('throws for a config the registration schema refuses, naming the key', () => {
		expect(() =>
			runDerivation(yearsToRetirement, {
				config: { retirementAge: 'late' } as unknown as { retirementAge: number },
				inputs: { age: 40 },
			}),
		).toThrow(/retirementAge/);
	});

	test('gives what the form runtime gives for the same inputs', () => {
		const config = documentEngine.validateForm({
			id: 'parity',
			derivations: [{ $type: 'years-to-retirement', id: 'years', retirementAge: 65, inputs: { age: 'age' } }],
			steps: [{ id: 'one', title: 'One', elements: [{ $type: 'number', name: 'age' }] }],
		});
		for (const age of [40, 70, '', 12]) {
			const runtime = createFormRuntime({
				engine: documentEngine,
				config,
				defaults: { age },
				host: { focus: vi.fn(), sync: vi.fn() },
			});
			expect(runtime.getDerived('years')).toEqual(
				runDerivation(yearsToRetirement, { config: { retirementAge: 65 }, inputs: { age } }),
			);
		}
	});

	test('gives a result at once for a derivation that answers at once, and a promise of it for one that does not', async () => {
		const sync = runDerivation(yearsToRetirement, { config: { retirementAge: 65 }, inputs: { age: 40 } });
		expectTypeOf(sync).toEqualTypeOf<DerivedResult>();
		expect(sync).toEqual({ status: 'ready', value: 25 });
		const answer = runDerivation(pensionProjection, {
			config: { url: 'https://api.example.com/p' },
			inputs: { age: 40, salary: 52000 },
			origins: ['https://api.example.com'],
			fetch: async () => new Response(JSON.stringify({ monthlyPension: 1200 })),
		});
		expectTypeOf(answer).toEqualTypeOf<Promise<DerivedResult>>();
		await expect(answer).resolves.toEqual({ status: 'ready', value: { monthlyPension: 1200 } });
	});

	test('runs the request of an asynchronous derive through the origin policy the engine applies', async () => {
		const fetch = vi.fn(async () => new Response(JSON.stringify({ monthlyPension: 1 })));
		const options = { config: { url: 'https://evil.example.com/p' }, inputs: { age: 40, salary: 1 }, fetch };
		await expect(runDerivation(pensionProjection, options)).resolves.toMatchObject({
			status: 'error',
			issues: [{ type: 'originRefused', params: { reason: 'origin', origin: 'https://evil.example.com' } }],
		});
		expect(fetch).not.toHaveBeenCalled();
		await expect(
			runDerivation(pensionProjection, { ...options, origins: ['https://evil.example.com'] }),
		).resolves.toMatchObject({ status: 'ready' });
	});

	test('gives derivationFailed with the status for a response that is not 2xx, and outputMismatch for a body output refuses', async () => {
		const base = {
			config: { url: 'https://api.example.com/p' },
			inputs: { age: 40, salary: 1 },
			origins: ['https://api.example.com'],
		};
		await expect(
			runDerivation(pensionProjection, { ...base, fetch: async () => new Response('', { status: 404 }) }),
		).resolves.toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', params: { reason: 'status', status: 404 } }],
		});
		await expect(
			runDerivation(pensionProjection, {
				...base,
				fetch: async () => new Response('{"monthlyPension":"a lot"}'),
			}),
		).resolves.toMatchObject({ status: 'error', issues: [{ type: 'outputMismatch' }] });
	});

	test('refuses an origin that is written as more than an origin, as the engine does', () => {
		expect(() =>
			runDerivation(pensionProjection, {
				config: { url: 'https://api.example.com/p' },
				inputs: { age: 40, salary: 1 },
				origins: ['https://api.example.com/v1'],
			}),
		).toThrow(/derivationOrigins/);
	});
});
