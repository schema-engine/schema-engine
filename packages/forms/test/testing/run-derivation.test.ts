import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormRuntime } from '@/runtime';
import { runDerivation } from '@/testing';
import { engine as documentEngine } from '../derivations/document-engine';
import { insuredSum, yearsToRetirement } from '../derivations/fixtures';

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

	test('hands the registration the config the schema parsed, and the fetch it was given', () => {
		const seen: unknown[] = [];
		const fetch = vi.fn();
		const reading = defineDerivation({
			...insuredSum,
			derive: ({ config, fetch: given }) => {
				seen.push(config, given);
				return 1;
			},
		});
		runDerivation(reading, { config: {}, inputs: { salary: 1, years: 2 }, fetch });
		expect(seen).toEqual([{}, fetch]);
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
		runDerivation(reading, { config: {}, inputs: { salary: 1, years: 2 } });
		await expect(request).rejects.toThrow('runDerivation was given no fetch');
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
});
