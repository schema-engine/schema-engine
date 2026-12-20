import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineDerivation } from '@/derivations/define-derivation';
import { resolveBoundProps } from '@/lib/bound-props';
import { createFormRuntime } from '@/runtime';
import { documentElements, useFreshFormId } from '../derivations/document-engine';
import { controlled, flush } from '../derivations/async-fixtures';
import { projection, yearsToRetirement } from '../derivations/fixtures';
import { chart, figure, uid } from './elements';

const list = defineDerivation({
	$type: 'list-of-salary',
	metadata: { name: 'List' },
	schema: z.strictObject({}),
	input: z.strictObject({ salary: z.number() }),
	output: z.strictObject({ items: z.array(z.number()) }),
	derive: ({ inputs }) => ({ items: [inputs.salary] }),
});

const age = { $type: 'number', name: 'age' };
const salary = { $type: 'number', name: 'salary' };
let formNumber = 0;

const base = [
	{ $type: 'years-to-retirement', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
	{ $type: 'projection', id: 'projection', inputs: { salary: 'salary' } },
	{ $type: 'list-of-salary', id: 'list', inputs: { salary: 'salary' } },
];

function start(
	elements: Record<string, unknown>[],
	defaults: Record<string, unknown> = {},
	extra: unknown[] = [],
	entries: unknown[] = base,
) {
	formNumber += 1;
	useFreshFormId();
	const engine = createFormEngine({
		elements: [...documentElements, chart, figure],
		derivations: [yearsToRetirement, projection, list, ...extra] as never,
	});
	const config = engine.validateForm({
		id: `bind-${formNumber}`,
		derivations: entries,
		steps: [{ id: 'one', title: 'One', elements: [age, salary, ...elements] }],
	});
	const runtime = createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });
	runtime.mount();
	const elementsOf = config.steps[0]?.elements ?? [];
	const resolve = (index: number) =>
		resolveBoundProps(engine, elementsOf[index + 2] as Record<string, unknown>, runtime.getDerived) as Record<
			string,
			unknown
		> & { derived: Record<string, { status: string; value?: unknown; issues?: unknown[] }> };
	return { runtime, resolve };
}

const figureOf = (value: unknown) => ({ $type: 'figure', id: uid(), label: 'Years', value });

describe('the props a bound element renders with', () => {
	test('a literal is left as written and has no entry in derived', () => {
		const { resolve } = start([figureOf(3)]);
		expect(resolve(0)).toMatchObject({ value: 3 });
		expect(resolve(0).derived).toEqual({});
	});

	test('an element that lists no bindable key is given back as it is', () => {
		const { resolve } = start([{ $type: 'number', name: 'other' }]);
		expect(resolve(0)).not.toHaveProperty('derived');
	});

	test('is the key schema default and idle while the derivation has no answer', () => {
		const { resolve } = start([figureOf({ $from: 'years-left' })]);
		expect(resolve(0)).toMatchObject({ value: 0, derived: { value: { status: 'idle', reason: 'absent' } } });
	});

	test('is the answer and ready once the inputs are there, and follows them', () => {
		const { runtime, resolve } = start([figureOf({ $from: 'years-left' })], { age: 40 });
		expect(resolve(0)).toMatchObject({ value: 25, derived: { value: { status: 'ready', value: 25 } } });
		runtime.container.setValue('age', 50);
		expect(resolve(0)).toMatchObject({ value: 15, derived: { value: { status: 'ready', value: 15 } } });
	});

	test('picks the member a path names', () => {
		const { resolve } = start([figureOf({ $from: 'projection', path: 'peak.capital' })], { salary: 1000 });
		expect(resolve(0)).toMatchObject({ value: 10000, derived: { value: { status: 'ready', value: 10000 } } });
	});

	test('is the same object while no result it reads has changed', () => {
		const { runtime, resolve } = start([figureOf({ $from: 'years-left' })], { age: 40 });
		const first = resolve(0);
		runtime.container.setValue('salary', 5);
		expect(resolve(0)).toBe(first);
		runtime.container.setValue('age', 41);
		expect(resolve(0)).not.toBe(first);
	});

	test('a path the ready answer has no member for is an error with pathMissing, never ready', () => {
		const { resolve } = start([figureOf({ $from: 'list', path: 'items.3' })], { salary: 10 });
		expect(resolve(0)).toMatchObject({
			value: 0,
			derived: {
				value: {
					status: 'error',
					issues: [{ type: 'pathMissing', params: { derivation: 'list', path: 'items.3' } }],
				},
			},
		});
	});

	test('a value the key schema refuses is an error for this element only, with outputMismatch and no value', () => {
		const { resolve, runtime } = start(
			[figureOf({ $from: 'projection' }), figureOf({ $from: 'projection', path: 'monthly' })],
			{ salary: 1200 },
		);
		expect(resolve(0)).toMatchObject({
			value: 0,
			derived: {
				value: {
					status: 'error',
					issues: [{ type: 'outputMismatch', params: { derivation: 'projection', key: 'value' } }],
				},
			},
		});
		expect(JSON.stringify(resolve(0).derived)).not.toContain('1200');
		expect(resolve(1)).toMatchObject({ value: 100, derived: { value: { status: 'ready' } } });
		expect(runtime.getDerived('projection')).toMatchObject({ status: 'ready' });
	});

	test('a chart keeps an array of points, and a list the schema refuses is an error', () => {
		const { resolve } = start([{ $type: 'chart', id: uid(), data: { $from: 'list', path: 'items' } }], {
			salary: 10,
		});
		expect(resolve(0)).toMatchObject({
			derived: { data: { status: 'error', issues: [{ type: 'outputMismatch' }] } },
		});
	});
});

describe('the props of an element while an asynchronous derivation runs', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	test('are pending, then ready, and the runtime tells its listeners when the answer lands', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime, resolve } = start([figureOf({ $from: 'years-left' })], { age: 40 }, [registration], [entry]);
		expect(resolve(0)).toMatchObject({ value: 0, derived: { value: { status: 'pending' } } });
		const listener = vi.fn();
		runtime.subscribe(listener);
		calls[0]?.resolve(25);
		await flush();
		expect(listener).toHaveBeenCalled();
		expect(resolve(0)).toMatchObject({ value: 25, derived: { value: { status: 'ready', value: 25 } } });
	});

	test('are error while the answer failed, and keep the last value the derivation had', async () => {
		const { calls, registration, entry } = controlled();
		const { runtime, resolve } = start([figureOf({ $from: 'years-left' })], { age: 40 }, [registration], [entry]);
		resolve(0);
		calls[0]?.resolve(25);
		await flush();
		runtime.container.setValue('age', 41);
		resolve(0);
		await flush();
		calls[1]?.reject(new Error('down'));
		await flush();
		expect(resolve(0)).toMatchObject({ value: 25, derived: { value: { status: 'error', value: 25 } } });
	});
});
