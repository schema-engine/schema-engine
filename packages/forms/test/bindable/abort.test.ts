import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { controlled, flush, spyOnWarnings } from '../derivations/async-fixtures';
import { documentElements } from '../derivations/document-engine';
import { figure } from './elements';

const { warn } = spyOnWarnings();
let formNumber = 0;

const age = { $type: 'number', name: 'age' };
const toggle = { $type: 'number', name: 'toggle' };
let elementNumber = 0;
const bound = (id: string, constraints?: unknown[]) => ({
	$type: 'figure',
	id: `figure-${(elementNumber += 1)}`,
	label: id,
	value: { $from: id },
	...(constraints ? { constraints } : {}),
});
const hideWhenToggled = [{ $type: 'hide', field: '$.toggle', operator: 'equals', value: 1 }];

function start(
	registrations: ReturnType<typeof controlled>['registration'][],
	derivations: unknown[],
	elements: unknown[],
	{ steps = [], defaults = {} }: { steps?: unknown[]; defaults?: Record<string, unknown> } = {},
) {
	formNumber += 1;
	const engine = createFormEngine({ elements: [...documentElements, figure], derivations: registrations });
	const config = engine.validateForm({
		id: `bound-abort-${formNumber}`,
		derivations,
		steps: [{ id: 'one', title: 'One', elements: [age, toggle, ...elements] }, ...steps],
	});
	const runtime = createFormRuntime({
		engine,
		config,
		defaults: { age: 40, toggle: 0, ...defaults },
		host: { focus: vi.fn(), sync: vi.fn() },
	});
	runtime.mount();
	return runtime;
}

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

describe('a pending call of a derivation that only bound elements read', () => {
	test('is aborted when the one element that binds it is hidden, and nothing new starts', async () => {
		const { calls, registration, entry } = controlled();
		const runtime = start([registration], [entry], [bound('years-left', hideWhenToggled)]);
		runtime.getDerived('years-left');
		expect(calls).toHaveLength(1);
		runtime.container.setValue('toggle', 1);
		expect(calls[0]?.signal.aborted).toBe(true);
		calls[0]?.resolve(25);
		await flush();
		expect(calls).toHaveLength(1);
	});

	test('runs again when the element takes part again and something reads', async () => {
		const { calls, registration, entry } = controlled();
		const runtime = start([registration], [entry], [bound('years-left', hideWhenToggled)]);
		runtime.getDerived('years-left');
		runtime.container.setValue('toggle', 1);
		runtime.container.setValue('toggle', 0);
		calls[0]?.resolve(25);
		await flush();
		runtime.getDerived('years-left');
		await flush();
		expect(calls).toHaveLength(2);
		expect(calls[1]?.signal.aborted).toBe(false);
	});

	test('is kept while another bound element still takes part', () => {
		const { calls, registration, entry } = controlled();
		const runtime = start([registration], [entry], [bound('years-left', hideWhenToggled), bound('years-left')]);
		runtime.getDerived('years-left');
		runtime.container.setValue('toggle', 1);
		expect(calls[0]?.signal.aborted).toBe(false);
	});

	test('is aborted when the only element that reads a derivation upstream of it is hidden', () => {
		const upstream = controlled('upstream-years');
		const dependent = controlled('dependent-years');
		const runtime = start(
			[upstream.registration, dependent.registration],
			[
				{ ...upstream.entry, id: 'upstream' },
				{ ...dependent.entry, id: 'dependent', inputs: { age: { $from: 'upstream' } } },
			],
			[bound('dependent', hideWhenToggled)],
		);
		runtime.getDerived('upstream');
		runtime.container.setValue('toggle', 1);
		expect(upstream.calls[0]?.signal.aborted).toBe(true);
	});

	test('is kept when no element binds it, since an action or the debugger may read it', () => {
		const { calls, registration, entry } = controlled();
		const runtime = start([registration], [entry], [{ ...bound('other'), value: 3 }]);
		runtime.getDerived('years-left');
		runtime.container.setValue('toggle', 1);
		expect(calls[0]?.signal.aborted).toBe(false);
	});
});

describe('where the elements that read a derivation are in the form', () => {
	test('a named element inside a hidden container is hidden with it', () => {
		const { calls, registration, entry } = controlled();
		const group = {
			$type: 'fieldSet',
			name: 'group',
			constraints: hideWhenToggled,
			elements: [{ ...bound('years-left'), name: 'shown' }],
		};
		const runtime = start([registration], [entry], [group]);
		runtime.getDerived('years-left');
		runtime.container.setValue('toggle', 1);
		expect(calls[0]?.signal.aborted).toBe(true);
	});

	test('an element in a row that is removed no longer reads, and one in a row that is left does', () => {
		const { calls, registration, entry } = controlled();
		const rows = { $type: 'arrayElements', name: 'contacts', elements: [bound('years-left')] };
		const runtime = start([registration], [entry], [rows], { defaults: { contacts: [{}, {}] } });
		runtime.getDerived('years-left');
		runtime.container.setValue('contacts', [{}]);
		expect(calls[0]?.signal.aborted).toBe(false);
		runtime.container.setValue('contacts', []);
		expect(calls[0]?.signal.aborted).toBe(true);
	});

	test('an element in a step that is skipped no longer reads', () => {
		const { calls, registration, entry } = controlled();
		const second = {
			id: 'two',
			title: 'Two',
			constraints: hideWhenToggled,
			elements: [{ ...bound('years-left'), name: 'seen' }],
		};
		const runtime = start([registration], [entry], [], { steps: [second] });
		runtime.getDerived('years-left');
		runtime.container.setValue('toggle', 1);
		expect(calls[0]?.signal.aborted).toBe(true);
	});

	test('a request that was aborted for it starts again when the element takes part, and not before', async () => {
		const { calls, registration, entry } = controlled();
		const runtime = start([registration], [entry], [bound('years-left', hideWhenToggled)]);
		runtime.getDerived('years-left');
		runtime.container.setValue('toggle', 1);
		calls[0]?.resolve(25);
		await flush();
		runtime.container.setValue('toggle', 0);
		runtime.getDerived('years-left');
		await flush();
		expect(calls).toHaveLength(2);
	});
});
