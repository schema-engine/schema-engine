import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import {
	ArrayElementContract,
	FieldSetContract,
	InputElementContract,
	SelectElementContract,
} from '@/default-elements';
import { logger } from '@/lib/logger';
import { createFormRuntime, type FormRuntime } from '@/runtime';
import type { BuilderActionRegistration } from '@/types';

const seen: Array<{ trigger: string; changed?: readonly string[] }> = [];
const probe: BuilderActionRegistration<'probe', z.ZodMiniObject> = {
	$type: 'probe',
	schema: z.object({}),
	metadata: { name: 'Probe', defaultTriggers: ['form_change'] },
	execute: async ({ trigger, changed }) => {
		seen.push({ trigger, ...(changed ? { changed } : {}) });
		return { success: true };
	},
};

const engine = createFormEngine({
	elements: [
		{ ...InputElementContract, render: () => null },
		{ ...SelectElementContract, render: () => null },
		{ ...ArrayElementContract, render: () => null },
		{ ...FieldSetContract, render: () => null },
	],
	actions: [probe],
});

const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });
const plan = (options: string[]) => ({
	$type: 'select',
	name: 'plan',
	options: options.map((value) => ({ value, label: value })),
});
const step = (id: string, elements: unknown[]) => ({ id, title: id, elements });
const form = (...steps: ReturnType<typeof step>[]) =>
	engine.validateForm({ id: 'live', steps, actions: [{ $type: 'probe', id: 'probe' }] });

const group = (elements: unknown[]) => ({ $type: 'fieldSet', name: 'address', elements });
const list = (elements: unknown[]) => ({ $type: 'arrayElements', name: 'contacts', elements });
const wizard = (...ids: string[]) => form(...ids.map((id) => step(id, [input(id)])));
const host = () => ({ focus: vi.fn(), sync: vi.fn() });
const started: Array<() => void> = [];
function start(config: ReturnType<typeof form>, previous?: FormRuntime, onChange?: (values: unknown) => void) {
	const runtime = createFormRuntime({ engine, config, host: host(), previous, onChange });
	started.push(runtime.mount());
	return runtime;
}
/** Starts a runtime for `next` in place of `runtime`, unmounting it first, as a renderer does. */
function replace(runtime: FormRuntime, next: ReturnType<typeof form>, onChange?: (values: unknown) => void) {
	started.pop()?.();
	return start(next, runtime, onChange);
}

beforeEach(() => {
	seen.length = 0;
	vi.spyOn(logger, 'warn').mockImplementation(() => logger);
});
afterEach(() => {
	for (const stop of started.splice(0)) stop();
	vi.restoreAllMocks();
});

describe('a runtime that replaces another after a config change', () => {
	test('keeps a typed value whose path and $type survive, drops a removed field and defaults a new one', () => {
		const first = start(form(step('main', [input('name'), input('note')])));
		first.container.setValue('name', 'Ada');
		first.container.setValue('note', 'gone soon');

		const next = replace(first, form(step('main', [input('name'), input('email', { defaultValue: 'a@b.co' })])));

		expect(next.container.getSnapshot().values).toEqual({ name: 'Ada', email: 'a@b.co' });
	});

	test('starts a field whose $type changed from its new default', () => {
		const first = start(form(step('main', [input('plan')])));
		first.container.setValue('plan', 'pro');

		const next = replace(first, form(step('main', [plan(['free', 'pro'])])));

		expect(next.container.getSnapshot().values['plan']).toBeUndefined();
	});

	test('takes the new default of a field the user never changed, so an edited defaultValue shows', () => {
		const first = start(form(step('main', [input('city', { defaultValue: 'Madrid' }), input('name')])));
		first.container.setValue('name', 'Ada');

		const next = replace(
			first,
			form(step('main', [input('city', { defaultValue: 'Lisbon' }), input('name', { defaultValue: 'Grace' })])),
		);

		expect(next.container.getSnapshot().values).toEqual({ city: 'Lisbon', name: 'Ada' });
	});

	test('keeps a value inside a named group, by its path', () => {
		const first = start(form(step('main', [group([input('city'), input('zip')])])));
		first.container.setValue('address.city', 'Lisbon');
		first.container.setValue('address.zip', '1000');

		const next = replace(
			first,
			form(step('main', [group([input('city'), input('street', { defaultValue: 'Main' })])])),
		);

		expect(next.container.getSnapshot().values).toEqual({ address: { city: 'Lisbon', street: 'Main' } });
	});

	test('keeps a value by its path when the group around it becomes a dotted name', () => {
		const first = start(form(step('main', [{ $type: 'fieldSet', name: 'address', elements: [input('city')] }])));
		first.container.setValue('address.city', 'Lisbon');

		const next = replace(first, form(step('main', [input('address.city')])));

		expect(next.container.getSnapshot().values).toEqual({ address: { city: 'Lisbon' } });
	});

	test('keeps the rows of a list, with their ids, defaulting a child added to its rows and dropping a removed one', () => {
		const first = start(form(step('main', [list([input('email'), input('phone')])])));
		first.container.fieldArray('contacts').append({ email: 'a@b.co', phone: '1' });
		first.container.fieldArray('contacts').append({ email: 'c@d.co', phone: '2' });
		const ids = first.container.getSnapshot().rowIds['contacts'];

		const next = replace(
			first,
			form(step('main', [list([input('email'), input('role', { defaultValue: 'member' })])])),
		);

		expect(next.container.getSnapshot().values['contacts']).toEqual([
			{ email: 'a@b.co', role: 'member' },
			{ email: 'c@d.co', role: 'member' },
		]);
		expect(next.container.getSnapshot().rowIds['contacts']).toEqual(ids);
	});

	test('keeps the rows of a list of values, and starts a list whose $type changed from its default', () => {
		const tags = { $type: 'arrayElements', name: 'tags', elements: [input('tag')] };
		const first = start(form(step('main', [tags, { ...tags, name: 'codes' }])));
		first.container.fieldArray('tags').append('a');
		first.container.fieldArray('tags').append('b');
		first.container.fieldArray('codes').append('x');

		const next = replace(first, form(step('main', [{ ...tags, label: 'Tags' }, input('codes')])));

		expect(next.container.getSnapshot().values).toEqual({ tags: ['a', 'b'] });
	});

	test('falls back to the new default for a kept value the new value schema refuses', () => {
		const first = start(form(step('main', [plan(['free', 'pro'])])));
		first.container.setValue('plan', 'pro');

		const next = replace(first, form(step('main', [plan(['free', 'team'])])));

		expect(next.container.getSnapshot().values['plan']).toBeUndefined();
	});

	test('drops a refused value in an added row when the row default the new config gives is refused too', () => {
		const rows = (options: string[]) => list([{ ...plan(options), defaultValue: 'pro' }, input('note')]);
		const first = start(form(step('main', [rows(['free', 'pro'])])));
		first.container.fieldArray('contacts').replace([
			{ plan: 'pro', note: 'a' },
			{ plan: 'pro', note: 'b' },
		]);

		const next = replace(first, form(step('main', [rows(['free', 'team'])])));

		expect(next.container.getSnapshot().values['contacts']).toEqual([{ plan: '', note: 'a' }, { note: 'b' }]);
	});

	test('measures dirty against the new defaults and starts with no touched marks and no errors', async () => {
		const first = start(form(step('main', [input('name', { rules: [{ $type: 'required' }] }), input('note')])));
		first.container.setValue('name', 'Ada');
		first.container.blur('name');
		first.container.setValue('note', '');
		await first.container.validate();
		first.container.setValue('name', '');
		await first.container.validate(['name']);
		expect(first.container.getSnapshot().errors['name']).toBeDefined();
		first.container.setValue('name', 'Ada');

		const next = replace(first, form(step('main', [input('name', { rules: [{ $type: 'required' }] })])));

		const snapshot = next.container.getSnapshot();
		expect(snapshot.dirty).toEqual({ name: true });
		expect(snapshot.touched).toEqual({});
		expect(snapshot.errors).toEqual({});
	});

	test('stays on the current step when it survives, and starts on the first step when it does not', async () => {
		const first = start(wizard('one', 'two', 'three'));
		expect(await first.next()).toBe('moved');
		expect(await first.next()).toBe('moved');

		const kept = replace(first, wizard('one', 'two', 'three', 'four'));
		expect(kept.getSnapshot().current).toBe('three');
		expect(
			kept
				.getSnapshot()
				.steps.filter((one) => one.visited)
				.map((one) => one.id),
		).toEqual(['one', 'two', 'three']);

		const restarted = replace(kept, wizard('one', 'two'));
		expect(restarted.getSnapshot().current).toBe('one');
	});

	test('reports what the config change did to the values through onChange and form_change, and nothing when it changed none', async () => {
		const first = start(form(step('main', [input('name'), input('note')])));
		first.container.setValue('name', 'Ada');
		first.container.setValue('note', 'gone soon');
		await vi.waitFor(() => expect(seen.at(-1)?.changed).toEqual(['note']));
		seen.length = 0;

		const onChange = vi.fn();
		const next = replace(
			first,
			form(step('main', [input('name'), input('email', { defaultValue: 'x' })])),
			onChange,
		);

		expect(onChange).toHaveBeenCalledWith({ name: 'Ada', email: 'x' });
		await vi.waitFor(() => expect(seen).toEqual([{ trigger: 'form_change', changed: ['note', 'email'] }]));

		seen.length = 0;
		const quiet = vi.fn();
		replace(
			next,
			form(step('main', [input('name', { label: 'Name' }), input('email', { defaultValue: 'x' })])),
			quiet,
		);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(quiet).not.toHaveBeenCalled();
		expect(seen).toEqual([]);
	});
});

describe('a visit that is open when the config changes', () => {
	/** What the form hears of its visits, from now on. */
	const heard = (runtime: FormRuntime) => {
		const events: unknown[] = [];
		runtime.container.subscribeFieldEvents((event) => events.push(event));
		return events;
	};

	test('goes on where the field survives, and commits against the value on arrival', () => {
		const first = start(form(step('main', [input('name', { defaultValue: 'A' })])));
		first.container.focus('name', { source: 'program' });
		first.container.setValue('name', 'Ada');

		const next = replace(first, form(step('main', [input('note'), input('name', { defaultValue: 'A' })])));
		const events = heard(next);
		expect(next.container.getFocusedPath()).toBe('name');
		next.container.blur('name');

		expect(events).toEqual([{ type: 'commit', path: 'name', value: 'Ada', previous: 'A', source: 'program' }]);
		expect(next.container.getSnapshot().touched).toEqual({ name: true });
	});

	test('goes on in a row of a list', () => {
		const rows = (...extra: string[]) =>
			form(step('main', [list([...extra, 'email', 'phone'].map((name) => input(name)))]));
		const first = start(rows());
		first.container.fieldArray('contacts').append([{}, {}]);
		first.container.focus('contacts.1.email', { source: 'user' });

		expect(replace(first, rows('role')).container.getFocusedPath()).toBe('contacts.1.email');
	});

	test('commits nothing for a value the new config gave the field', () => {
		const first = start(form(step('main', [input('city', { defaultValue: 'Porto' })])));
		first.container.focus('city', { source: 'user' });

		const next = replace(first, form(step('main', [input('city', { defaultValue: 'Lisbon' })])));
		const events = heard(next);
		next.container.blur('city');

		expect(events).toEqual([]);
	});

	test('is over where the field or its row is gone, or its $type changed', () => {
		const inName = () => {
			const runtime = start(form(step('main', [input('plan'), input('name')])));
			runtime.container.focus('plan', { source: 'user' });
			return runtime;
		};
		expect(replace(inName(), form(step('main', [input('name')]))).container.getFocusedPath()).toBeUndefined();
		expect(replace(inName(), form(step('main', [plan(['a'])]))).container.getFocusedPath()).toBeUndefined();

		const rows = (count: number) =>
			form(
				step('main', [
					{
						...list([input('email'), input('phone')]),
						defaultValue: Array.from({ length: count }, () => ({ email: 'x' })),
					},
				]),
			);
		const seeded = start(rows(2));
		seeded.container.focus('contacts.1.email', { source: 'user' });
		expect(replace(seeded, rows(1)).container.getFocusedPath()).toBeUndefined();
	});
});

describe('a runtime that takes over some time after it was made', () => {
	const config = () => form(step('main', [input('name', { defaultValue: 'A' }), input('city')]));
	const later = () =>
		form(step('main', [input('note', { defaultValue: 'N' }), input('name', { defaultValue: 'A' })]));

	/** Makes the next runtime while `previous` is still on screen, as a render does. */
	const made = (previous: FormRuntime, onChange?: (values: unknown) => void) =>
		createFormRuntime({ engine, config: later(), host: host(), previous, onChange });

	test('has the values and the visit the replaced form has by then, and tells of neither', () => {
		const first = start(config());
		first.container.focus('city', { source: 'user' });
		const next = made(first);
		const events: unknown[] = [];
		next.container.subscribeFieldEvents((event) => events.push(event));

		first.container.focus('name', { source: 'user' });
		first.container.setValue('name', 'Ada');
		first.container.setValue('city', 'Lisbon');
		next.takeOver();

		const { values, errors, touched } = next.container.getSnapshot();
		expect({ values, errors, touched }).toMatchObject({
			values: { note: 'N', name: 'Ada' },
			errors: {},
			touched: {},
		});
		expect(values).not.toHaveProperty('city');
		expect(next.container.getFocusedPath()).toBe('name');
		expect(events).toEqual([]);
		next.container.blur('name');
		expect(events).toEqual([{ type: 'commit', path: 'name', value: 'Ada', previous: 'A', source: 'user' }]);
	});

	test('takes over once, and not once it is mounted', () => {
		const first = start(config());
		const next = made(first);
		next.takeOver();
		first.container.setValue('name', 'Ada');
		next.takeOver();
		expect(next.container.getSnapshot().values).toMatchObject({ name: 'A' });

		const mounted = made(first);
		const unmount = mounted.mount();
		first.container.setValue('name', 'Bo');
		mounted.takeOver();
		expect(mounted.container.getSnapshot().values).toMatchObject({ name: 'Ada' });
		unmount();
	});

	test('reports the values once when it is mounted, compared with those it took over', () => {
		const first = start(config());
		const onChange = vi.fn();
		const next = made(first, onChange);
		first.container.setValue('name', 'Ada');

		next.takeOver();
		expect(onChange).not.toHaveBeenCalled();
		started.push(next.mount());

		expect(onChange.mock.calls).toEqual([[{ note: 'N', name: 'Ada' }]]);
	});
});
