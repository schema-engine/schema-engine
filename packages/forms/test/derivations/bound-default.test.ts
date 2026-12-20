import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFormRuntime } from '@/runtime';
import { resolveBoundProps } from '@/lib/bound-props';
import { toHydration } from '@/state-container/hydration';
import { flush, spyOnWarnings } from './async-fixtures';
import { age, salary, yearsLeft } from './document-engine';
import { prefilled, startAsyncBound, startBound } from './bound-default-fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

describe('a field whose default a derivation answers', () => {
	test('follows the derivation while the user has not changed it, without being dirty', () => {
		const form = startBound();
		expect(form.value('years')).toBeUndefined();
		form.set('age', 40);
		expect(form.value('years')).toBe(25);
		expect(form.dirty('years')).toBe(false);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
		expect(form.dirty('years')).toBe(false);
	});

	test('keeps what the user wrote while its default keeps moving, and reset restores the latest default', () => {
		const form = startBound({ defaults: { age: 40 } });
		expect(form.value('years')).toBe(25);
		form.set('years', 10);
		form.set('age', 50);
		expect(form.value('years')).toBe(10);
		expect(form.dirty('years')).toBe(true);
		form.set('age', 40);
		form.runtime.container.reset();
		expect(form.value('age')).toBe(40);
		expect(form.value('years')).toBe(25);
		expect(form.dirty('years')).toBe(false);
		form.set('age', 60);
		expect(form.value('years')).toBe(5);
	});

	test('follows again once the user types back the suggestion', () => {
		const form = startBound({ defaults: { age: 40 } });
		form.set('years', 10);
		form.set('years', 25);
		expect(form.dirty('years')).toBe(false);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
	});

	test('is emptied when the input of the derivation is, unless the user changed it', () => {
		const form = startBound({ defaults: { age: 40 } });
		form.set('age', '');
		expect(form.value('years')).toBeUndefined();
		expect(form.dirty('years')).toBe(false);
		form.set('age', 40);
		form.set('years', 3);
		form.set('age', '');
		expect(form.value('years')).toBe(3);
	});

	test('is in the values the runtime reports, and in the changed paths of form_change', async () => {
		const onChange = vi.fn();
		const form = startBound({ mounted: false });
		const runtime = createFormRuntime({
			engine: form.engine,
			config: form.config,
			host: { focus: vi.fn() },
			onChange,
		});
		runtime.mount();
		runtime.container.setValue('age', 40);
		expect(onChange).toHaveBeenLastCalledWith({ age: 40, years: 25 });
	});

	test('notifies a subscriber once for the change of its input, with the derived value in place', () => {
		const form = startBound();
		const seen: unknown[] = [];
		form.runtime.container.subscribe(() => seen.push(form.value('years')));
		form.set('age', 40);
		expect(seen).toEqual([25]);
	});

	test('ends no visit with a commit when the derivation moved the value the user was on', async () => {
		const form = startBound({ defaults: { age: 40 } });
		const commits: unknown[] = [];
		form.runtime.container.subscribeFieldEvents((event) => {
			if (event.type === 'commit') commits.push(event);
		});
		form.runtime.container.focus('years', { source: 'user' });
		form.set('age', 50);
		form.runtime.container.blur('years');
		expect(form.value('years')).toBe(15);
		expect(commits).toEqual([]);
	});

	test('feeds a derivation that reads it, in the same change', () => {
		const sum = { $type: 'number', name: 'sum', label: 'Sum', readOnly: true, defaultValue: { $from: 'sum' } };
		const form = startBound({
			elements: [age, salary, prefilled(), sum],
			derivations: [yearsLeft, { $type: 'insured-sum', id: 'sum', inputs: { salary: 'salary', years: 'years' } }],
			defaults: { salary: 10 },
		});
		form.set('age', 40);
		expect(form.value('sum')).toBe(250);
		form.set('years', 2);
		expect(form.value('sum')).toBe(20);
	});

	test('is bound once per path: the first element of two at one path decides it', () => {
		const other = { $type: 'number', name: 'years', label: 'Years', defaultValue: { $from: 'other' } };
		const form = startBound({
			derivations: [yearsLeft, { ...yearsLeft, id: 'other', retirementAge: 70 }],
			steps: [
				{ id: 'one', title: 'One', elements: [age, prefilled()] },
				{ id: 'two', title: 'Two', elements: [other] },
			],
			defaults: { age: 40 },
		});
		expect(form.value('years')).toBe(25);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
	});

	test('is not written while it is hidden, and follows once it shows', () => {
		const form = startBound({
			elements: [
				age,
				{ $type: 'checkbox', name: 'on', label: 'On' },
				prefilled({ constraints: [{ $type: 'show', field: 'on', operator: 'equals', value: true }] }),
			],
			defaults: { age: 40 },
		});
		expect(form.value('years')).toBeUndefined();
		form.set('on', true);
		expect(form.value('years')).toBe(25);
		form.set('on', false);
		form.set('age', 50);
		expect(form.value('years')).toBe(25);
		form.set('on', true);
		expect(form.value('years')).toBe(15);
	});
});

describe('a value the application gives for a bound path', () => {
	test('wins until the inputs of the derivation change', () => {
		const form = startBound({ defaults: { age: 40, years: 12 } });
		expect(form.value('years')).toBe(12);
		expect(form.dirty('years')).toBe(false);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
	});

	test('given to reset wins until the inputs of the derivation change', () => {
		const form = startBound({ defaults: { age: 40 } });
		form.runtime.container.reset({ age: 30, years: 7 });
		expect(form.value('years')).toBe(7);
		expect(form.dirty('years')).toBe(false);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
		form.runtime.container.reset();
		expect(form.value('age')).toBe(30);
		expect(form.value('years')).toBe(35);
	});

	test('is not one reset was not given: reset without the path takes the derived default', () => {
		const form = startBound({ defaults: { age: 40, years: 12 } });
		form.runtime.container.reset({ age: 30 });
		expect(form.value('years')).toBe(35);
	});

	test('does not fetch while it wins', async () => {
		const form = startAsyncBound({ defaults: { age: 40, years: 12 } });
		await flush();
		expect(form.calls).toHaveLength(0);
		form.set('age', 50);
		expect(form.calls).toHaveLength(1);
	});
});

describe('a config that changes while the form is in use', () => {
	const replace = (form: ReturnType<typeof startBound>, defaults?: Record<string, unknown>) => {
		const config = form.engine.validateForm({
			id: form.config.id,
			derivations: [{ ...yearsLeft, retirementAge: 70 }],
			steps: [{ id: 'one', title: 'One', elements: [age, prefilled()] }],
		});
		const runtime = createFormRuntime({
			engine: form.engine,
			config,
			defaults,
			previous: form.runtime,
			host: { focus: vi.fn() },
		});
		runtime.mount();
		return runtime;
	};

	test('keeps a value the user changed', () => {
		const form = startBound({ defaults: { age: 40 } });
		form.set('years', 3);
		expect(replace(form, { age: 40 }).container.getValue('years')).toBe(3);
	});

	test('replaces a derived value the user did not change', () => {
		const form = startBound({ defaults: { age: 40 } });
		expect(replace(form, { age: 40 }).container.getValue('years')).toBe(30);
	});

	test('does not bring back a value of the application that a change of the inputs had replaced', () => {
		const defaults = { age: 40, years: 12 };
		const form = startBound({ defaults });
		form.set('age', 50);
		expect(replace(form, defaults).container.getValue('years')).toBe(20);
	});
});

describe('a derived default of an asynchronous derivation', () => {
	test('is applied when it arrives, keeps while the next is pending and keeps the last one after a failure', async () => {
		const form = startAsyncBound({ defaults: { age: 40 } });
		expect(form.value('years')).toBeUndefined();
		form.calls[0]!.resolve(25);
		await flush();
		expect(form.value('years')).toBe(25);
		form.set('age', 50);
		expect(form.value('years')).toBe(25);
		form.calls[1]!.reject(new Error('down'));
		await flush();
		expect(form.value('years')).toBe(25);
		expect(form.runtime.getDerived('years-left')?.status).toBe('error');
	});

	test('does not overwrite what the user wrote while it was pending', async () => {
		const form = startAsyncBound({ defaults: { age: 40 } });
		form.set('years', 3);
		form.calls[0]!.resolve(25);
		await flush();
		expect(form.value('years')).toBe(3);
		form.runtime.container.reset();
		form.calls[1]!.resolve(25);
		await flush();
		expect(form.value('years')).toBe(25);
	});

	test('is not asked before the runtime mounts', async () => {
		const form = startAsyncBound({ defaults: { age: 40 }, mounted: false });
		await flush();
		expect(form.calls).toHaveLength(0);
		form.runtime.mount();
		expect(form.calls).toHaveLength(1);
	});

	test('keeps the value it gave once the runtime is unmounted, however the inputs change', async () => {
		const form = startAsyncBound({ defaults: { age: 40 } });
		form.calls[0]!.resolve(25);
		await flush();
		form.stop();
		form.set('age', 50);
		expect(form.value('years')).toBe(25);
		form.runtime.mount();
		form.calls[1]!.resolve(15);
		await flush();
		expect(form.value('years')).toBe(15);
	});

	test('cached by the run before a reset is asked again, and the reset keeps the latest default meanwhile', async () => {
		const form = startAsyncBound({ defaults: { age: 40 } });
		form.calls[0]!.resolve(25);
		await flush();
		form.set('years', 3);
		form.runtime.container.reset();
		expect(form.value('years')).toBe(25);
		expect(form.calls).toHaveLength(2);
	});
});

describe('the server render and the client that hydrates it', () => {
	test('both hold the synchronous derived default in the server snapshot, and the client is not dirty', () => {
		const server = startBound({ defaults: { age: 40 }, mounted: false });
		const snapshot = server.runtime.container.getServerSnapshot();
		expect(snapshot.values.years).toBe(25);
		expect(snapshot.dirty.years).toBeUndefined();
		const client = createFormRuntime({
			engine: server.engine,
			config: server.config,
			defaults: { age: 40 },
			snapshot: toHydration(snapshot),
			host: { focus: vi.fn() },
		});
		expect(client.container.getServerSnapshot().values.years).toBe(25);
		expect(client.container.getSnapshot().dirty.years).toBeUndefined();
		client.container.setValue('age', 50);
		expect(client.container.getValue('years')).toBe(15);
	});

	test('keeps a value the hydration holds that the derivation did not answer', () => {
		const server = startBound({ defaults: { age: 40 }, mounted: false });
		server.set('years', 3);
		const client = createFormRuntime({
			engine: server.engine,
			config: server.config,
			defaults: { age: 40 },
			snapshot: toHydration(server.runtime.container.getSnapshot()),
			host: { focus: vi.fn() },
		});
		client.mount();
		expect(client.container.getValue('years')).toBe(3);
		expect(client.container.getSnapshot().dirty.years).toBe(true);
	});
});

describe('a derived default the field refuses', () => {
	const elements = [age, prefilled({ max: 20 })];

	test('is dropped, warned once with the path and the code and never the value', () => {
		const form = startBound({ elements, defaults: { age: 50 } });
		expect(form.value('years')).toBe(15);
		form.set('age', 23);
		expect(form.value('years')).toBeUndefined();
		form.set('age', 22);
		const refusals = warn.mock.calls.filter(([message]) => message.includes("'years'"));
		expect(refusals).toHaveLength(1);
		expect(refusals[0]![0]).toContain('outputMismatch');
		expect(JSON.stringify(refusals[0])).not.toMatch(/42|43/);
	});

	test("is the error of the field's derived.defaultValue, while the derivation stays ready", () => {
		const form = startBound({ elements, defaults: { age: 23 } });
		const element = form.config.steps[0]!.elements[1]!;
		const props = resolveBoundProps(form.engine, element, form.runtime.getDerived);
		expect((props as { derived?: Record<string, unknown> }).derived?.defaultValue).toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch', source: 'derivation', params: { derivation: 'years-left' } }],
		});
		expect(props.defaultValue).toBeUndefined();
		expect(form.runtime.getDerived('years-left')?.status).toBe('ready');
	});

	test('is one whose path the answer has no member for, and the same object comes back until the result changes', () => {
		const form = startBound({
			derivations: [{ $type: 'projection', id: 'p', inputs: { salary: 'salary' } }],
			elements: [salary, prefilled({ defaultValue: { $from: 'p', path: 'peak.capital' } })],
			defaults: { salary: 10 },
		});
		expect(form.value('years')).toBe(100);
		const element = form.config.steps[0]!.elements[1]!;
		const read = form.runtime.getDerived;
		const first = resolveBoundProps(form.engine, element, read);
		expect(resolveBoundProps(form.engine, element, read)).toBe(first);
		expect((first as { derived?: Record<string, unknown> }).derived?.defaultValue).toMatchObject({
			status: 'ready',
			value: 100,
		});
	});
});
