import { afterEach, describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime, type FormRuntime } from '@/runtime';
import { wizardSpec } from '@/recipes/built-in-specs';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { age, documentElements, yearsLeft } from '../derivations/document-engine';
import { prefilled } from '../derivations/bound-default-fixtures';
import { yearsToRetirement } from '../derivations/fixtures';

const engine = createFormEngine({
	elements: documentElements,
	derivations: [yearsToRetirement],
	recipes: [defineFormRecipe(wizardSpec, { slots: {} })],
});

const started: Array<() => void> = [];
const host = () => ({ focus: vi.fn(), sync: vi.fn() });
const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });
const step = (id: string, elements: unknown[]) => ({ id, title: id, elements });
const form = (...steps: ReturnType<typeof step>[]) => engine.validateForm({ id: 'live', steps });

function start(config: ReturnType<typeof form>) {
	const runtime = createFormRuntime({ engine, config, host: host() });
	started.push(runtime.mount());
	return runtime;
}

afterEach(() => {
	for (const stop of started.splice(0)) stop();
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
		next.takeOver?.();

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
		next.takeOver?.();
		first.container.setValue('name', 'Ada');
		next.takeOver?.();
		expect(next.container.getSnapshot().values).toMatchObject({ name: 'A' });

		const mounted = made(first);
		const unmount = mounted.mount();
		first.container.setValue('name', 'Bo');
		mounted.takeOver?.();
		expect(mounted.container.getSnapshot().values).toMatchObject({ name: 'Ada' });
		unmount();
	});

	test('ignores the server errors of a submission made before it took over', async () => {
		const first = start(config());
		const next = made(first);
		const submitted = await next.container.submit();
		if (submitted.outcome !== 'passed') throw new Error(`The submission ended ${submitted.outcome}`);
		first.container.setValue('city', 'Lisbon');

		next.takeOver?.();
		submitted.setServerErrors({ name: { message: 'Taken' } });

		expect(next.container.getSnapshot().errors).toEqual({});
	});

	test('reports the values once when it is mounted, compared with those it took over', () => {
		const first = start(config());
		const onChange = vi.fn();
		const next = made(first, onChange);
		first.container.setValue('name', 'Ada');

		next.takeOver?.();
		expect(onChange).not.toHaveBeenCalled();
		started.push(next.mount());

		expect(onChange.mock.calls).toEqual([[{ note: 'N', name: 'Ada' }]]);
	});
});

describe('a runtime that took over is the one that would be made at that moment', () => {
	const contacts = {
		$type: 'arrayElements',
		name: 'contacts',
		elements: [input('email'), input('phone')],
		defaultValue: [{ email: 'a' }, { email: 'b' }],
	};
	const document = (first: unknown[] = []) =>
		engine.validateForm({
			id: 'live',
			view: { $type: wizardSpec.$type },
			derivations: [yearsLeft],
			steps: [
				step('one', [...first, { ...age, defaultValue: 40 }, input('salary'), prefilled(), contacts]),
				step('two', [input('last')]),
			],
		});
	const made = (previous: FormRuntime, name = 'note') =>
		createFormRuntime({
			engine,
			config: document([input(name, { defaultValue: 'N' })]),
			host: host(),
			previous,
		});
	const state = ({ container, getSnapshot }: FormRuntime) => {
		const { values, rowIds, owned, dirty, touched, errors, participation } = container.getSnapshot();
		const { current, steps } = getSnapshot();
		return {
			held: { values, rowIds, owned, dirty, touched, errors, participation, current, steps },
			focused: container.getFocusedPath(),
		};
	};
	const set = (path: string, value: unknown) => (runtime: FormRuntime) => runtime.container.setValue(path, value);
	const focus = (path: string) => (runtime: FormRuntime) => runtime.container.focus(path, { source: 'user' });
	const nothing = (): void => undefined;

	test.each<{
		what: string;
		before?: (runtime: FormRuntime) => unknown;
		meanwhile: (runtime: FormRuntime) => unknown;
	}>([
		{ what: 'an edit of an unrelated field', meanwhile: set('salary', '10') },
		{ what: 'an edit of what the derivation reads', meanwhile: set('age', 60) },
		{ what: 'an edit of the derived field', meanwhile: set('years', 7) },
		{ what: 'a derived field handed back', before: set('years', 7), meanwhile: set('years', 25) },
		{
			what: 'a derived field handed back with its value',
			before: set('years', 7),
			meanwhile: ({ container }) => container.write?.([{ path: 'years', value: 7, owned: false }]),
		},
		{ what: 'a move of the focus', before: focus('salary'), meanwhile: focus('age') },
		{ what: 'a reset', before: set('salary', '10'), meanwhile: ({ container }) => container.reset() },
		{ what: 'a reset to values', meanwhile: ({ container }) => container.reset({ age: 50, years: 3 }) },
		{ what: 'a row removed', meanwhile: ({ container }) => container.fieldArray('contacts').remove(0) },
		{ what: 'a row added', meanwhile: ({ container }) => container.fieldArray('contacts').append({ email: 'c' }) },
		{ what: 'a step', meanwhile: (runtime) => runtime.next() },
	])('after $what', async ({ before = nothing, meanwhile }) => {
		const first = start(document());
		await before(first);
		const next = made(first);

		await meanwhile(first);
		const fresh = made(first);
		next.takeOver?.();

		expect(state(next)).toEqual(state(fresh));
		for (const runtime of [next, fresh]) runtime.container.setValue('age', 61);
		expect(state(next)).toEqual(state(fresh));
	});

	test('and from a runtime that never took over itself', () => {
		const first = start(document());
		const hidden = made(first, 'hidden');
		first.container.setValue('salary', '10');
		const next = made(hidden);

		first.container.setValue('salary', '100');
		next.takeOver?.();

		expect(next.container.getSnapshot().values).toMatchObject({ salary: '100', years: 25 });
	});
});
