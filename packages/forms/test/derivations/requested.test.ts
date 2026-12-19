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
		skippable,
	}: {
		/** The elements of a second step, which the same condition skips. */
		skippable?: unknown[];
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
			...(skippable ? [{ id: 'two', title: 'Two', constraints: hideWhenToggled, elements: skippable }] : []),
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

	/** A form whose derivation has answered 25 for the age 40. */
	const answered = async () => {
		const form = start([hideable()]);
		form.read();
		form.calls[0]!.resolve(25);
		await flush();
		return form;
	};

	test.each([
		['having been read while hidden', true],
		['without a read while hidden', false],
	])('asks again for a request it let go of while pending, once shown, %s', async (_, readHidden) => {
		const { read, hide, show, calls } = start([hideable()]);
		read();

		hide();
		if (readHidden) expect(read()).toEqual(HIDDEN);
		calls[0]!.reject(new DOMException('aborted', 'AbortError'));
		await flush();
		show();

		expect(read()).toMatchObject({ status: 'pending' });
		expect(calls.map(({ signal }) => signal.aborted)).toEqual([true, false]);
	});

	test('keeps a settled answer for the inputs it has while hidden, and asks nothing once shown', async () => {
		const { read, hide, show, calls } = await answered();

		hide();
		expect(read()).toEqual({ status: 'ready', value: 25 });
		show();

		expect(read()).toEqual({ status: 'ready', value: 25 });
		expect(calls).toHaveLength(1);
	});

	test('keeps a failure for the inputs it has while hidden, and asks nothing once shown', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { read, hide, show, calls } = start([hideable()]);
		read();
		calls[0]!.reject(new Error('down'));
		await flush();

		hide();
		expect(read()).toMatchObject({ status: 'error' });
		show();

		expect(read()).toMatchObject({ status: 'error' });
		expect(calls).toHaveLength(1);
	});

	test('is not ready with the answer for other inputs, and asks with that answer held once shown', async () => {
		const { runtime, read, hide, show, calls } = await answered();

		hide();
		runtime.container.setValue('age', 50);

		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(1);
		show();
		expect(read()).toEqual({ status: 'pending', value: 25 });
		expect(calls).toHaveLength(2);
	});

	test('is not ready with an older answer when the inputs move first and the element hides after', async () => {
		const { runtime, read, hide, calls } = await answered();

		runtime.container.setValue('age', 50);
		read();
		hide();

		expect(calls[1]?.signal.aborted).toBe(true);
		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(2);
	});

	test('is not ready with the answer before a run that failed, once the inputs move while it is hidden', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { runtime, read, hide, calls } = await answered();
		runtime.container.setValue('age', 50);
		read();
		calls[1]!.reject(new Error('down'));
		await flush();

		hide();
		runtime.container.setValue('age', 60);

		expect(read()).toEqual(HIDDEN);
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

	test('is not ready in a derivation that reads a hidden one whose inputs moved', async () => {
		const upstream = controlled('upstream-moved');
		const dependent = controlled('dependent-moved');
		const registration = {
			...dependent.registration,
			input: z.object({ age: z.number() }),
		} as typeof dependent.registration;
		const { runtime, read, hide, show } = start([hideable('dependent')], {
			registrations: [upstream.registration, registration],
			derivations: [
				{ ...upstream.entry, id: 'upstream' },
				{ ...dependent.entry, id: 'dependent', inputs: { age: { $from: 'upstream' } } },
			],
		});
		read('dependent');
		upstream.calls[0]!.resolve(25);
		await flush();
		read('dependent');
		dependent.calls[0]!.resolve(30);
		await flush();

		hide();
		expect(read('dependent')).toEqual({ status: 'ready', value: 30 });
		runtime.container.setValue('age', 50);

		expect([read('dependent'), read('upstream')]).toEqual([HIDDEN, HIDDEN]);
		show();
		expect(read('dependent')).toEqual({ status: 'pending', value: 30 });
		expect([upstream.calls.length, dependent.calls.length]).toEqual([2, 1]);
	});

	test('is nothing for what an element below a container with no name reads in a skipped step', () => {
		const { read, calls } = start([], {
			defaults: { toggle: 1 },
			skippable: [{ $type: 'box', elements: [reads('boxed')] }],
		});

		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(0);
	});

	test('is nothing for what an element below a container with no name reads inside a hidden one', () => {
		const inner = { $type: 'box', elements: [reads('boxed')] };
		const { read, calls } = start(
			[{ $type: 'box', name: 'group', constraints: hideWhenToggled, elements: [inner] }],
			{
				defaults: { toggle: 1 },
			},
		);

		expect(read()).toEqual(HIDDEN);
		expect(calls).toHaveLength(0);
	});

	test('is asked for an element below a container with no name in a row only while there is a row', () => {
		const rows = {
			$type: 'arrayElements',
			name: 'contacts',
			elements: [
				{ $type: 'number', name: 'amount' },
				{ $type: 'box', elements: [reads('boxed')] },
			],
		};
		const { runtime, read, calls } = start([rows], { defaults: { contacts: [] } });
		expect(read()).toEqual(HIDDEN);

		runtime.container.fieldArray('contacts').append({});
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
