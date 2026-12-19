import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import type { FormEngineRuntime } from '@/engine/form-engine';
import { createFormRuntime } from '@/runtime';
import { BaseStaticSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { figure } from '../bindable/elements';
import { controlled, flush } from './async-fixtures';
import { documentElements } from './document-engine';

let formNumber = 0;

/** A container that may go without a name, so no path reaches its children. */
const box = defineInput({
	$type: 'box',
	childPaths: [{ keys: ['elements'], list: true }],
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('box'),
		elements: z.array(z.looseObject({ $type: z.string() })),
	}),
	metadata: { name: 'Box', category: 'input' },
	render: () => null,
});

const hideWhenToggled = [{ $type: 'hide', field: '$.toggle', operator: 'equals', value: 1 }];
const reads = (id: string, derivation = 'years-left', more: Record<string, unknown> = {}) => ({
	$type: 'figure',
	id,
	label: id,
	value: { $from: derivation },
	...more,
});
const hideable = (derivation?: string) => reads('hideable', derivation, { constraints: hideWhenToggled });

function start(
	elements: unknown[],
	{
		defaults = {},
		registrations,
		derivations,
	}: {
		defaults?: Record<string, unknown>;
		registrations?: ReturnType<typeof controlled>['registration'][];
		derivations?: unknown[];
	} = {},
) {
	formNumber += 1;
	const slow = controlled(`requested-${formNumber}`);
	const engine: FormEngineRuntime = createFormEngine({
		elements: [...documentElements, figure, box],
		derivations: registrations ?? [slow.registration],
	});
	const config = engine.validateForm({
		id: `requested-${formNumber}`,
		derivations: derivations ?? [slow.entry],
		steps: [
			{
				id: 'one',
				title: 'One',
				elements: [{ $type: 'number', name: 'age' }, { $type: 'number', name: 'toggle' }, ...elements],
			},
		],
	});
	const runtime = createFormRuntime({
		engine,
		config,
		defaults: { age: 40, toggle: 0, ...defaults },
		host: { focus: vi.fn(), sync: vi.fn() },
	});
	runtime.mount();
	const read = (id = 'years-left') => runtime.getDerived(id);
	const hide = () => runtime.container.setValue('toggle', 1);
	const show = () => runtime.container.setValue('toggle', 0);
	return { runtime, read, hide, show, calls: slow.calls };
}

const HIDDEN = { status: 'idle', reason: 'hidden' };

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('what the runtime asks for', () => {
	test('is nothing while every element that binds the derivation is hidden, and the request once one shows', () => {
		const { read, show, calls } = start([hideable()], { defaults: { toggle: 1 } });

		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(0);
		show();
		expect(read()).toMatchObject({ status: 'pending' });
		expect(calls).toHaveLength(1);
	});

	test('keeps the answer it holds while hidden, however the inputs move, and asks again once shown', async () => {
		const { runtime, read, hide, show, calls } = start([hideable()]);
		read();
		calls[0]!.resolve(25);
		await flush();

		hide();
		runtime.container.setValue('age', 50);

		expect(read()).toEqual({ status: 'ready', value: 25 });
		expect(calls).toHaveLength(1);
		show();
		expect(read()).toEqual({ status: 'pending', value: 25 });
		expect(calls).toHaveLength(2);
	});

	test('keeps the answer it holds when the inputs move first and the element hides after', async () => {
		const { runtime, read, hide, calls } = start([hideable()]);
		read();
		calls[0]!.resolve(25);
		await flush();

		runtime.container.setValue('age', 50);
		read();
		hide();

		expect(calls[1]?.signal.aborted).toBe(true);
		expect(read()).toEqual({ status: 'ready', value: 25 });
		expect(calls).toHaveLength(2);
	});

	test('says it is hidden, not that an input is absent, once the input is back while it stays hidden', () => {
		const { runtime, read, hide, calls } = start([hideable()]);
		runtime.container.setValue('age', undefined);
		expect(read()).toEqual({ status: 'idle', reason: 'absent' });

		hide();
		runtime.container.setValue('age', 50);

		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(0);
	});

	test('does not ask again for a request it let go of, however often it is read', async () => {
		const { read, hide, calls } = start([hideable()]);
		read();

		hide();

		expect(calls[0]?.signal.aborted).toBe(true);
		expect(read()).toEqual(HIDDEN);
		calls[0]!.resolve(25);
		await flush();
		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(1);
	});

	test('follows the rows: asked while a row holds a bound element, and not once the last is removed', () => {
		const rows = { $type: 'arrayElements', name: 'contacts', elements: [reads('in-row')] };
		const { runtime, read, calls } = start([rows], { defaults: { contacts: [] } });
		expect(read()).toEqual(HIDDEN);

		runtime.container.fieldArray('contacts').append({});
		read();
		expect(calls).toHaveLength(1);
		runtime.container.fieldArray('contacts').remove(0);

		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(1);
	});

	test('reads an element whose id is digits only as an element, not as a row', () => {
		const { read, calls } = start([reads('2026')]);
		read();
		expect(calls).toHaveLength(1);
	});

	test('is asked for what an element below a container with no name reads, which nothing can hide', () => {
		const { read, calls } = start([{ $type: 'box', elements: [reads('boxed')] }, hideable()], {
			defaults: { toggle: 1 },
		});
		read();
		expect(calls).toHaveLength(1);
	});

	test('is asked while any one element that binds it takes part', () => {
		const { read, calls } = start([hideable(), reads('always')], { defaults: { toggle: 1 } });
		read();
		expect(calls).toHaveLength(1);
	});

	test('is asked when nothing binds the derivation, since an action or the debugger reads it', () => {
		const { read, calls } = start([], { defaults: { toggle: 1 } });
		read();
		expect(calls).toHaveLength(1);
	});

	test.each([
		['one that runs over time', true],
		['one that answers at once', false],
	])('is nothing for what only a hidden element reads through %s', (_, async) => {
		const upstream = controlled('upstream-years');
		const dependent = controlled('dependent-years');
		const registration = async
			? dependent.registration
			: {
					...dependent.registration,
					async: false,
					derive: ({ inputs }: { inputs: { age: number } }) => inputs.age,
				};
		const { read, calls } = start([hideable('dependent')], {
			defaults: { toggle: 1 },
			registrations: [upstream.registration, registration as typeof dependent.registration],
			derivations: [
				{ ...upstream.entry, id: 'upstream' },
				{ ...dependent.entry, id: 'dependent', inputs: { age: { $from: 'upstream' } } },
			],
		});

		expect(read('dependent')).toEqual(HIDDEN);
		expect(read('upstream')).toEqual(HIDDEN);
		expect([upstream.calls.length, dependent.calls.length, calls.length]).toEqual([0, 0, 0]);
	});
});
