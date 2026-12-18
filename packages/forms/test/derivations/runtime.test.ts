import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import * as z from 'zod/mini';
import { standardSchema } from '@schema-engine/registry';
import { defineDerivation } from '@/derivations/define-derivation';
import { logger } from '@/lib/logger';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import type { BuilderActionBaseContext } from '@/types';
import { engine as baseEngine, useFreshFormId } from './document-engine';
import { projection, yearsToRetirement } from './fixtures';

const insured = { $type: 'insured-sum', id: 'insured', inputs: { salary: 'salary', years: { $from: 'years-left' } } };
const yearsLeft = { $type: 'years-to-retirement', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } };
const age = { $type: 'number', name: 'age' };
const salary = { $type: 'number', name: 'salary' };

let warn: MockInstance<typeof logger.warn>;
beforeEach(() => {
	useFreshFormId();
	warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
});
afterEach(() => {
	warn.mockRestore();
});

/** The warnings the runtime logs for a derivation, which start with its id (the form's own start with the form). */
const failures = (): unknown[][] => warn.mock.calls.filter(([message]) => message.startsWith('Derivation'));

let formNumber = 0;
function start(
	derivations: unknown[],
	{
		elements = [age, salary],
		defaults,
		extra,
		actions,
		mounted = true,
	}: {
		mounted?: boolean;
		elements?: unknown[];
		defaults?: Record<string, unknown>;
		extra?: Parameters<typeof baseEngine.extend>[0];
		actions?: unknown[];
	} = {},
) {
	formNumber += 1;
	const engine = extra ? baseEngine.extend(extra) : baseEngine;
	const config = engine.validateForm({
		id: `runtime-${formNumber}`,
		derivations,
		...(actions ? { actions } : {}),
		steps: [{ id: 'one', title: 'One', elements }],
	});
	const runtime = createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });
	if (mounted) runtime.mount();
	return { engine, runtime };
}

describe('a derivation the runtime holds', () => {
	test('is ready with its value in the same pass that made its inputs valid, and never pending', () => {
		const { runtime } = start([yearsLeft]);
		const seen: string[] = [];
		runtime.subscribe(() => seen.push(runtime.getDerived('years-left')?.status ?? 'none'));
		runtime.container.setValue('age', 40);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 25 });
		expect(seen.length).toBeGreaterThan(0);
		expect(seen).not.toContain('pending');
		expect(seen.at(-1)).toBe('ready');
	});

	test('is undefined for an id the form does not list', () => {
		const { runtime } = start([yearsLeft]);
		expect(runtime.getDerived('nothing')).toBeUndefined();
	});

	test('is idle with reason absent while an input is empty, and logs nothing', () => {
		const { runtime } = start([yearsLeft]);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('age', 40);
		runtime.container.setValue('age', '');
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'absent' });
		expect(failures()).toEqual([]);
	});

	test('is idle with reason absent while its input field takes no part', () => {
		const hidden = {
			...age,
			constraints: [{ $type: 'hide', field: '$.salary', operator: 'equals', value: 1 }],
		};
		const { runtime } = start([yearsLeft], { elements: [hidden, salary], defaults: { age: 40 } });
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 25 });
		runtime.container.setValue('salary', 1);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('salary', 2);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 25 });
	});

	test('is idle with reason invalid, holding the path and code but no value, when the input schema refuses an input', () => {
		const strict = defineDerivation({
			...yearsToRetirement,
			$type: 'strict-years',
			input: z.strictObject({ age: z.number().check(z.gte(18)) }),
		});
		const { runtime } = start([{ ...yearsLeft, $type: 'strict-years' }], { extra: { derivations: [strict] } });
		runtime.container.setValue('age', 7);
		const result = runtime.getDerived('years-left');
		expect(result).toMatchObject({
			status: 'idle',
			reason: 'invalid',
			issues: [
				{ type: 'inputMismatch', source: 'derivation', params: { derivation: 'years-left', path: 'age' } },
			],
		});
		expect(JSON.stringify(result)).not.toContain('7');
		expect(failures()).toEqual([]);
	});

	test('keeps its result object while nothing it reads changes, and is not run again', () => {
		const derive = vi.fn(yearsToRetirement.derive);
		const counted = defineDerivation({ ...yearsToRetirement, $type: 'counted-years', derive });
		const { runtime } = start([{ ...yearsLeft, $type: 'counted-years' }], {
			defaults: { age: 40 },
			extra: { derivations: [counted] },
		});
		const first = runtime.getDerived('years-left');
		runtime.container.setValue('salary', 10);
		expect(runtime.getDerived('years-left')).toBe(first);
		runtime.container.setValue('age', 41);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 24 });
		expect(derive).toHaveBeenCalledTimes(2);
	});

	test('is never called when nobody reads it', () => {
		const derive = vi.fn(yearsToRetirement.derive);
		const counted = defineDerivation({ ...yearsToRetirement, $type: 'counted-years', derive });
		const { runtime } = start([{ ...yearsLeft, $type: 'counted-years' }], { extra: { derivations: [counted] } });
		runtime.container.setValue('age', 40);
		runtime.container.setValue('age', 41);
		runtime.getSnapshot();
		expect(derive).not.toHaveBeenCalled();
	});

	test('is computed from the start values, as server markup reads them', () => {
		const { runtime } = start([yearsLeft], { defaults: { age: 30 } });
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 35 });
	});

	test('is computed again from the defaults after a reset, forgetting the answer it held', () => {
		const flaky = defineDerivation({
			...yearsToRetirement,
			$type: 'flaky-years',
			derive: ({ inputs }) => {
				if (inputs.age > 100) throw new Error('too old');
				return inputs.age;
			},
		});
		const { runtime } = start([{ ...yearsLeft, $type: 'flaky-years' }], {
			defaults: { age: 30 },
			extra: { derivations: [flaky] },
		});
		runtime.container.setValue('age', 31);
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 101);
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'error', value: 31 });
		runtime.container.reset();
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 30 });
		runtime.container.setValue('age', '');
		runtime.container.reset();
		runtime.container.setValue('age', 101);
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'error', value: undefined });
	});
});

const counting = (calls: number[]) =>
	defineDerivation({
		...yearsToRetirement,
		$type: 'counting-years',
		derive: ({ inputs }) => {
			calls.push(inputs.age);
			return inputs.age;
		},
	});

describe('a form that lists derivations, run on an engine that registers none', () => {
	test('gives undefined from getDerived and says why in the log, once', () => {
		const { runtime } = start([yearsLeft], { defaults: { age: 30 } });
		warn.mockClear();
		const bare = createFormEngine({});
		const again = createFormRuntime({
			engine: bare,
			config: runtime.config,
			defaults: { age: 30 },
			host: { focus: vi.fn(), sync: vi.fn() },
		});
		expect(again.getDerived('years-left')).toBeUndefined();
		expect(again.getDerived('years-left')).toBeUndefined();
		const logged = warn.mock.calls.filter(([message]) => message.includes('registers none'));
		expect(logged).toHaveLength(1);
		expect(logged[0]?.[0]).toContain('getDerived gives undefined');
	});
});

describe('a derivation the runtime holds across a reset', () => {
	test('forgets what it held when the form was reset while no runtime was mounted', () => {
		const calls: number[] = [];
		const { runtime } = start([{ ...yearsLeft, $type: 'counting-years' }], {
			defaults: { age: 30 },
			extra: { derivations: [counting(calls)] },
			mounted: false,
		});
		runtime.container.setValue('age', 31);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 31 });
		runtime.container.reset();
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 30 });
		expect(calls).toEqual([31, 30]);
	});

	test('computes again after a reset that put the same inputs back, since it forgot the held answer', () => {
		const calls: number[] = [];
		const { runtime } = start([{ ...yearsLeft, $type: 'counting-years' }], {
			defaults: { age: 30 },
			extra: { derivations: [counting(calls)] },
			mounted: false,
		});
		runtime.getDerived('years-left');
		runtime.container.reset();
		runtime.getDerived('years-left');
		expect(calls).toEqual([30, 30]);
	});
});

describe('a derivation that fails', () => {
	const flaky = defineDerivation({
		...yearsToRetirement,
		$type: 'flaky-years',
		derive: ({ inputs }) => {
			if (inputs.age > 100) throw new Error('too old');
			return inputs.age;
		},
	});
	const entry = { ...yearsLeft, $type: 'flaky-years' };

	test('when derive throws is error with derivationFailed, and keeps the last value', () => {
		const { runtime } = start([entry], { defaults: { age: 30 }, extra: { derivations: [flaky] } });
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 30 });
		runtime.container.setValue('age', 101);
		expect(runtime.getDerived('years-left')).toEqual({
			status: 'error',
			value: 30,
			issues: [
				{
					type: 'derivationFailed',
					source: 'derivation',
					params: { derivation: 'years-left', derivationType: 'flaky-years', reason: 'threw' },
					message: 'too old',
				},
			],
		});
		runtime.container.setValue('age', 50);
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 50 });
	});

	test('when output refuses the answer is error with outputMismatch at the path', () => {
		const wrong = defineDerivation({
			...yearsToRetirement,
			$type: 'wrong-years',
			output: z.strictObject({ a: z.number() }),
			derive: () => ({ a: 'x' }) as unknown as { a: number },
		});
		const { runtime } = start([{ ...yearsLeft, $type: 'wrong-years' }], {
			defaults: { age: 30 },
			extra: { derivations: [wrong] },
		});
		expect(runtime.getDerived('years-left')).toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch', params: { derivation: 'years-left', path: 'a' } }],
		});
	});

	test('is logged once per derivation and kind, naming it and never a value or the thrown message of data', () => {
		const { runtime } = start([entry], { defaults: { age: 30 }, extra: { derivations: [flaky] } });
		runtime.container.setValue('age', 101);
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 102);
		runtime.getDerived('years-left');
		runtime.container.setValue('age', 103);
		runtime.getDerived('years-left');
		const logged = failures();
		expect(logged).toHaveLength(1);
		const [message, ...details] = logged[0] ?? [];
		expect(message).toContain("'years-left'");
		expect(message).toContain('flaky-years');
		expect(message).toContain('derivationFailed');
		expect(message).not.toMatch(/10[123]/);
		expect(details[0]).toBeInstanceOf(Error);
	});

	test('warns once, naming it, when its input is invalid and the parse-time kind check could not run', () => {
		const opaque = defineDerivation({
			...yearsToRetirement,
			$type: 'opaque-years',
			input: standardSchema<{ age: number }>((value) =>
				typeof (value as { age: unknown }).age === 'number'
					? { value: value as { age: number } }
					: { issues: [{ message: 'not a number', path: ['age'] }] },
			),
		});
		const { runtime } = start([{ ...yearsLeft, $type: 'opaque-years' }], {
			elements: [{ $type: 'input', name: 'age' }, salary],
			defaults: { age: 'abc' },
			extra: { derivations: [opaque] },
		});
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'idle', reason: 'invalid' });
		runtime.container.setValue('age', 'abcd');
		runtime.getDerived('years-left');
		const logged = failures();
		expect(logged).toHaveLength(1);
		expect(logged[0]?.[0]).toContain("'years-left'");
		expect(JSON.stringify(logged)).not.toContain('abc');
	});
});

const reader = (path: string) => ({
	$type: 'insured-sum',
	id: 'reader',
	inputs: { salary: 'salary', years: { $from: 'projection', path } },
});

describe('a derivation that reads another', () => {
	test('gets its ready value, in graph order whichever order the form lists them', () => {
		const { runtime } = start([insured, yearsLeft], { defaults: { age: 45, salary: 100 } });
		expect(runtime.getDerived('insured')).toEqual({ status: 'ready', value: 2000 });
		runtime.container.setValue('age', 55);
		expect(runtime.getDerived('insured')).toEqual({ status: 'ready', value: 1000 });
	});

	test('is idle with reason absent while what it reads is idle', () => {
		const { runtime } = start([yearsLeft, insured], { defaults: { salary: 100 } });
		expect(runtime.getDerived('insured')).toEqual({ status: 'idle', reason: 'absent' });
	});

	test('is error with upstreamFailed while what it reads is an error, and logs the failure once, for the one that failed', () => {
		const broken = defineDerivation({
			...yearsToRetirement,
			derive: () => {
				throw new Error('broken');
			},
		});
		const { runtime } = start([yearsLeft, insured], {
			defaults: { age: 45, salary: 100 },
			extra: { derivations: [broken] },
		});
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'error' });
		expect(runtime.getDerived('insured')).toMatchObject({
			status: 'error',
			value: undefined,
			issues: [
				{
					type: 'upstreamFailed',
					source: 'derivation',
					params: { derivation: 'insured', upstream: 'years-left' },
				},
			],
		});
		expect(failures()).toHaveLength(1);
	});

	test('is idle with reason absent while its own field input is empty, though what it reads is an error, and upstreamFailed once the field is filled', () => {
		const broken = defineDerivation({
			...yearsToRetirement,
			derive: () => {
				throw new Error('broken');
			},
		});
		const { runtime } = start([yearsLeft, insured], {
			defaults: { age: 45 },
			extra: { derivations: [broken] },
		});
		expect(runtime.getDerived('years-left')).toMatchObject({ status: 'error' });
		expect(runtime.getDerived('insured')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('salary', 100);
		expect(runtime.getDerived('insured')).toMatchObject({ status: 'error', issues: [{ type: 'upstreamFailed' }] });
	});

	test('reads a member of an object answer by path, and is error with pathMissing when the answer has none', () => {
		const loose = defineDerivation({
			...projection,
			$type: 'loose-projection',
			output: z.record(z.string(), z.number()),
			derive: ({ inputs }) => ({ monthly: inputs.salary / 12 }),
		});
		const source = { $type: 'loose-projection', id: 'projection', inputs: { salary: 'salary' } };
		const found = start([source, reader('monthly')], {
			defaults: { salary: 120 },
			extra: { derivations: [loose] },
		});
		expect(found.runtime.getDerived('reader')).toEqual({ status: 'ready', value: 120 * 10 });
		const missing = start([source, reader('yearly')], {
			defaults: { salary: 120 },
			extra: { derivations: [loose] },
		});
		expect(missing.runtime.getDerived('reader')).toMatchObject({
			status: 'error',
			issues: [{ type: 'pathMissing', params: { derivation: 'reader', input: 'years', path: 'yearly' } }],
		});
		const logged = failures();
		expect(logged).toHaveLength(1);
		expect(logged[0]?.[0]).toContain("'reader'");
		expect(logged[0]?.[0]).toContain("'yearly'");
		missing.runtime.container.setValue('salary', 130);
		missing.runtime.getDerived('reader');
		expect(failures()).toHaveLength(1);
	});

	test('is idle with reason invalid, holding no value, while what it reads is invalid', () => {
		const opaque = defineDerivation({
			...yearsToRetirement,
			$type: 'text-years',
			input: standardSchema<{ age: number }>((value) =>
				typeof (value as { age: unknown }).age === 'number'
					? { value: value as { age: number } }
					: { issues: [{ message: 'not a number', path: ['age'] }] },
			),
		});
		const { runtime } = start([{ ...yearsLeft, $type: 'text-years' }, insured], {
			elements: [{ $type: 'input', name: 'age' }, salary],
			defaults: { age: 'abc', salary: 100 },
			extra: { derivations: [opaque] },
		});
		expect(runtime.getDerived('insured')).toMatchObject({
			status: 'idle',
			reason: 'invalid',
			issues: [
				{ type: 'inputMismatch', params: { derivation: 'insured', input: 'years', upstream: 'years-left' } },
			],
		});
		expect(JSON.stringify(runtime.getDerived('insured'))).not.toContain('abc');
	});
});

describe('an action that reads a derivation', () => {
	test('gets the answer the runtime gives, and undefined for an id the form does not list', async () => {
		const seen: unknown[][] = [];
		const { runtime } = start([yearsLeft, insured], {
			defaults: { age: 45, salary: 100 },
			actions: [{ $type: 'read-derived', id: 'read', triggers: ['form_change'] }],
			extra: {
				actions: [
					{
						$type: 'read-derived',
						schema: z.object({}),
						metadata: { name: 'Read derived' },
						execute: (context: BuilderActionBaseContext) => {
							seen.push([context.form.getDerived?.('insured'), context.form.getDerived?.('nothing')]);
							return { success: true };
						},
					},
				],
			},
		});
		runtime.container.setValue('age', 50);
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		expect(seen[0]?.[0]).toEqual({ status: 'ready', value: 1500 });
		expect(seen[0]?.[0]).toBe(runtime.getDerived('insured'));
		expect(seen[0]?.[1]).toBeUndefined();
	});
});
