import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { controlled, flush, spyOnWarnings } from './async-fixtures';
import { age, documentElements, salary } from './document-engine';
import { defineDerivation } from '@/derivations/define-derivation';
import { animal, BREEDS, choiceElements, controlledBreeds } from '../bindable/options';
import { prefilled, startAsyncBound } from './bound-default-fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

/** Whether `promise` has settled once every pending continuation has run. */
const settled = async (promise: Promise<unknown>): Promise<boolean> => {
	let done = false;
	void promise.then(
		() => (done = true),
		() => (done = true),
	);
	await flush();
	return done;
};

const note = { $type: 'input', name: 'note', label: 'Note' };

let choiceNumber = 0;

const start = (entry: Record<string, unknown> = {}, elements: unknown[] = [age, prefilled(), note]) =>
	startAsyncBound({ elements, defaults: { age: 40 } }, entry);

const validatingPaths = (form: ReturnType<typeof start>) =>
	Object.keys(form.runtime.container.getSnapshot().validating);

describe('a check of a field a pending derivation writes', () => {
	test('submit waits for the answer and captures it', async () => {
		const form = start();
		const submitting = form.runtime.submit();
		expect(await settled(submitting)).toBe(false);
		expect(form.runtime.getSnapshot().submission.status).toBe('validating');
		form.calls[0]!.resolve(25);
		expect(await submitting).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ age: 40, years: 25 }, expect.anything());
	});

	/** Runs `work` this many microtasks after the answer 25 is in, to fall between the end of a wait and what follows it. */
	const afterAnswer = (form: ReturnType<typeof start>, microtasks: number, work: () => void) => {
		let done = false;
		form.runtime.container.subscribe(() => {
			if (done || form.value('years') !== 25) return;
			done = true;
			let after = Promise.resolve();
			for (let count = 0; count < microtasks; count += 1) after = after.then(() => undefined);
			void after.then(work);
		});
	};

	test('a change of what a default is derived from, however soon after the answer, is never submitted with the old default', async () => {
		for (let microtasks = 0; microtasks < 12; microtasks += 1) {
			const form = start();
			afterAnswer(form, microtasks, () => form.set('age', 45));
			const submitting = form.runtime.submit();
			form.calls[0]!.resolve(25);
			await flush();
			form.calls[1]?.resolve(20);
			await submitting;
			const submitted = form.onSubmit.mock.calls[0]?.[0];
			expect(submitted, `${microtasks} microtasks after`).toEqual(
				submitted?.age === 45 ? { age: 45, years: 20 } : { age: 40, years: 25 },
			);
		}
	});

	test.each([0, 1, 2, 3])(
		'a reset %i microtasks after the answer overtakes a check that was waiting for it',
		async (microtasks) => {
			const form = start();
			afterAnswer(form, microtasks, () => form.runtime.container.reset());
			const checking = form.runtime.container.validate(['years']);
			form.calls[0]!.resolve(25);

			expect((await checking).outcome).toBe('overtaken');
		},
	);

	test('validate and checkValidity wait, and judge the value that arrived', async () => {
		const form = start({}, [age, prefilled({ rules: [{ $type: 'required' }] })]);
		const validating = form.runtime.container.validate(['years']);
		const checking = form.runtime.container.checkValidity(['years']);
		expect(await settled(validating)).toBe(false);
		expect(await settled(checking)).toBe(false);
		form.calls[0]!.resolve(25);
		expect((await validating).outcome).toBe('passed');
		expect(await checking).toBe(true);
	});

	test('a step is not left before the answer arrives', async () => {
		const form = startAsyncBound({
			defaults: { age: 40 },
			steps: [
				{ id: 'one', title: 'One', elements: [age, prefilled()] },
				{ id: 'two', title: 'Two', elements: [note] },
			],
		});
		const moving = form.runtime.next();
		expect(await settled(moving)).toBe(false);
		expect(form.runtime.getSnapshot().current).toBe('one');
		form.calls[0]!.resolve(25);
		expect(await moving).toBe('moved');
	});

	test('waits for the debounce of the derivation too', async () => {
		const form = start({ debounce: 300 });
		const submitting = form.runtime.submit();
		expect(await settled(submitting)).toBe(false);
		expect(form.calls).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(300);
		form.calls[0]!.resolve(25);
		expect(await submitting).toBe('submitted');
	});

	test('waits for the newest inputs, not for an answer they overtook', async () => {
		const form = start();
		const submitting = form.runtime.submit();
		await flush();
		form.set('age', 50);
		form.calls[0]!.resolve(25);
		expect(await settled(submitting)).toBe(false);
		form.calls[1]!.resolve(15);
		expect(await submitting).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ age: 50, years: 15 }, expect.anything());
	});

	test('goes on after a failed derivation, with the value the field holds', async () => {
		const form = start();
		const submitting = form.runtime.submit();
		await flush();
		form.calls[0]!.reject(new Error('down'));
		expect(await submitting).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ age: 40 }, expect.anything());
	});

	test('stops waiting once the user writes the field', async () => {
		const form = start();
		const submitting = form.runtime.submit();
		await flush();
		form.set('years', 3);
		expect(await submitting).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ age: 40, years: 3 }, expect.anything());
	});

	test('does not wait for a field the user has written, however long its derivation takes', async () => {
		const form = start();
		form.set('years', 3);
		expect(await form.runtime.submit()).toBe('submitted');
	});

	test('is given up by a reset, which leaves nothing validating', async () => {
		const form = start();
		const submitting = form.runtime.submit();
		const validating = form.runtime.container.validate(['years']);
		const checking = form.runtime.container.checkValidity(['years']);
		await flush();
		form.runtime.container.reset();
		expect(await submitting).toBe('cancelled');
		expect((await validating).outcome).toBe('overtaken');
		expect(await checking).toBe(false);
		expect(validatingPaths(form)).toEqual([]);
		expect(form.runtime.getSnapshot().submission.status).toBe('idle');
	});

	test('is given up by an unmount, which leaves nothing validating', async () => {
		const form = start();
		const submitting = form.runtime.submit();
		const validating = form.runtime.container.validate(['years']);
		await flush();
		form.stop();
		expect(await submitting).toBe('cancelled');
		expect((await validating).outcome).toBe('overtaken');
		expect(validatingPaths(form)).toEqual([]);
	});

	test('judges the value the field holds in a runtime that is not mounted, which asks for no answer', async () => {
		const form = startAsyncBound({
			elements: [age, prefilled({ rules: [{ $type: 'required' }] })],
			defaults: { age: 40 },
			mounted: false,
		});
		expect((await form.runtime.container.validate(['years'])).outcome).toBe('invalid');
		expect(await form.runtime.submit()).toBe('invalid');
		form.set('years', 3);
		expect(await form.runtime.submit()).toBe('submitted');
		expect(form.calls).toHaveLength(0);
	});

	test('waits again when an input changes between the answer and the check', async () => {
		const form = start();
		let changed = false;
		form.runtime.container.subscribe(() => {
			if (changed || form.value('years') !== 25) return;
			changed = true;
			queueMicrotask(() => form.set('age', 45));
		});
		const submitting = form.runtime.submit();
		await flush();
		form.calls[0]!.resolve(25);
		expect(await settled(submitting)).toBe(false);
		expect(form.onSubmit).not.toHaveBeenCalled();
		form.calls[1]!.resolve(20);
		expect(await submitting).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ age: 45, years: 20 }, expect.anything());
	});

	test('does not check the form a reset started in the same turn', async () => {
		const form = start({}, [age, prefilled({ rules: [{ $type: 'required' }] })]);
		const validating = form.runtime.container.validate(['years']);
		const checking = form.runtime.container.checkValidity(['years']);
		await flush();
		form.set('age', '');
		form.runtime.container.reset();
		expect((await validating).outcome).toBe('overtaken');
		expect(await checking).toBe(false);
		expect(form.runtime.container.getSnapshot().errors).toEqual({});
		expect(validatingPaths(form)).toEqual([]);
	});

	test('does not wait for the default of a field the derivation reads as absent', async () => {
		const sum = { $type: 'number', name: 'sum', label: 'Sum', defaultValue: { $from: 'sum' } };
		const form = startAsyncBound(
			{ elements: [age, salary, prefilled({ disabled: true }), sum], defaults: { age: 40, salary: 10 } },
			{},
			[{ $type: 'insured-sum', id: 'sum', inputs: { salary: 'salary', years: 'years' } }],
		);
		const submitting = form.runtime.submit();
		expect(await settled(submitting)).toBe(true);
		expect(await submitting).toBe('submitted');
	});

	test('waits for a bound field inside a group its derivation reads whole', async () => {
		const total = defineDerivation({
			$type: 'house-total',
			metadata: { name: 'House total' },
			schema: z.strictObject({}),
			input: z.strictObject({ house: z.looseObject({ years: z.number() }) }),
			output: z.number(),
			derive: ({ inputs }) => inputs.house.years * 2,
		});
		const slow = controlled('slow-years-in-group');
		const engine = createFormEngine({ elements: documentElements, derivations: [slow.registration, total] });
		const config = engine.validateForm({
			id: 'grouped',
			derivations: [slow.entry, { $type: 'house-total', id: 'total', inputs: { house: 'house' } }],
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						age,
						{ $type: 'fieldSet', name: 'house', elements: [prefilled()] },
						{ $type: 'number', name: 'total', label: 'Total', defaultValue: { $from: 'total' } },
					],
				},
			],
		});
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { age: 40 },
			host: { focus: vi.fn() },
		});
		runtime.mount();
		const validating = runtime.container.validate(['total']);
		expect(await settled(validating)).toBe(false);
		slow.calls[0]!.resolve(25);
		expect((await validating).outcome).toBe('passed');
		expect(runtime.container.getValue('total')).toBe(50);
	});

	test('of another field does not wait, and neither does the field_commit of it', async () => {
		const form = start();
		expect((await form.runtime.container.validate(['note'])).outcome).toBe('passed');
		expect(await form.runtime.container.checkValidity(['note', 'age'])).toBe(true);
	});

	test('of a hidden or disabled field does not wait', async () => {
		const form = start({}, [age, prefilled({ disabled: true })]);
		expect(await form.runtime.submit()).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ age: 40 }, expect.anything());
	});

	test('waits for the bound field a derivation of a checked field reads', async () => {
		const sum = { $type: 'number', name: 'sum', label: 'Sum', defaultValue: { $from: 'sum' } };
		const form = startAsyncBound(
			{ elements: [age, salary, prefilled(), sum], defaults: { age: 40, salary: 10 } },
			{},
			[{ $type: 'insured-sum', id: 'sum', inputs: { salary: 'salary', years: 'years' } }],
		);
		const validating = form.runtime.container.validate(['sum']);
		expect(await settled(validating)).toBe(false);
		form.calls[0]!.resolve(25);
		expect((await validating).outcome).toBe('passed');
		expect(form.value('sum')).toBe(250);
	});

	test('does not delay the actions of a field_commit of another field', async () => {
		const run = vi.fn(async () => ({ success: true }));
		const audit = { $type: 'audit', schema: z.object({}), metadata: { name: 'Audit' }, execute: run };
		const slow = controlled('slow-years-commit');
		const engine = createFormEngine({
			elements: documentElements,
			derivations: [slow.registration],
			actions: [audit],
		});
		const config = engine.validateForm({
			id: 'commit',
			actions: [{ $type: 'audit', id: 'log', triggers: ['field_commit'] }],
			derivations: [slow.entry],
			steps: [{ id: 'one', title: 'One', elements: [age, prefilled(), note] }],
		});
		const runtime = createFormRuntime({ engine, config, defaults: { age: 40 }, host: { focus: vi.fn() } });
		runtime.mount();
		runtime.container.focus('note', { source: 'user' });
		runtime.container.setValue('note', 'x');
		runtime.container.blur('note');
		await flush();
		expect(run).toHaveBeenCalledOnce();
	});
});

describe('a field whose derived default arrives', () => {
	const required = () => start({}, [age, prefilled({ rules: [{ $type: 'required' }] })]);
	const errorsOf = (form: ReturnType<typeof start>) =>
		form.runtime.container.getSnapshot().errors.years?.all.map(({ type }) => type);

	test('is checked again when it shows an error, and not when nobody has looked at it', async () => {
		const seen = required();
		seen.runtime.container.focus('years', { source: 'user' });
		seen.runtime.container.blur('years');
		await seen.runtime.container.checkValidity(['note']);
		seen.set('age', 40);
		await seen.runtime.container.validate([]);
		expect(errorsOf(seen)).toBeUndefined();

		const untouched = start({}, [age, prefilled({ max: 1 })]);
		untouched.calls[0]!.resolve(25);
		await flush();
		expect(untouched.runtime.container.getSnapshot().errors).toEqual({});
	});

	test('loses the error a check of the empty field left', async () => {
		const form = required();
		const container = form.runtime.container;
		container.reportNative({ years: { type: 'valueMissing' } });
		await flush();
		expect(errorsOf(form)).toBeUndefined();
		form.set('years', '');
		await flush();
		await container.validate(['years']);
		expect(errorsOf(form)).toContain('required');
		container.reset();
		await flush();
		expect(errorsOf(form)).toBeUndefined();
	});

	test('keeps the visit the user is in from committing it, and is validated when it showed an error', async () => {
		const form = start({}, [age, prefilled({ rules: [{ $type: 'required' }] })]);
		const container = form.runtime.container;
		const commits = vi.fn();
		container.subscribeFieldEvents((event) => event.type === 'commit' && commits(event));
		form.set('age', '');
		await container.validate(['years']);
		expect(errorsOf(form)).toContain('required');
		container.focus('years', { source: 'user' });
		form.set('age', 40);
		// The first call ignores its aborted signal, so the lane runs the next one once it has ended.
		form.calls[0]!.resolve(0);
		await flush();
		form.calls[1]!.resolve(25);
		await flush();
		expect(errorsOf(form)).toBeUndefined();
		container.blur('years');
		expect(commits).not.toHaveBeenCalled();
	});

	test('drops the error a server gave the value it replaces', async () => {
		const form = start();
		form.calls[0]!.resolve(25);
		await flush();
		const result = await form.runtime.container.submit();
		if (result.outcome !== 'passed') throw new Error(result.outcome);
		result.setServerErrors({ years: { type: 'taken' } });
		expect(errorsOf(form)).toEqual(['taken']);
		form.set('age', 50);
		form.calls[1]!.resolve(15);
		await flush();
		expect(errorsOf(form)).toBeUndefined();
	});
});

describe('a change made while the form reports a derived default', () => {
	test('asks the derivation again', async () => {
		const slow = controlled('slow-years-reported');
		const engine = createFormEngine({ elements: documentElements, derivations: [slow.registration] });
		const config = engine.validateForm({
			id: 'reported',
			derivations: [slow.entry],
			steps: [{ id: 'one', title: 'One', elements: [age, prefilled()] }],
		});
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { age: 40 },
			host: { focus: vi.fn() },
			onChange: (values) => {
				if (values.age === 40 && values.years === 25) runtime.container.setValue('age', 45);
			},
		});
		runtime.mount();
		slow.calls[0]!.resolve(25);
		await flush();
		expect(slow.calls.map((call) => call.age)).toEqual([40, 45]);
		slow.calls[1]!.resolve(20);
		await flush();
		expect(runtime.container.getValue('years')).toBe(20);
	});
});

describe('a derived default of a field whose options are still to come', () => {
	const firstBreed = defineDerivation({
		$type: 'first-breed',
		metadata: { name: 'First breed' },
		schema: z.strictObject({}),
		input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
		output: z.string(),
		derive: ({ inputs }) => BREEDS[inputs.animal][0].value,
	});

	const startChoice = () => {
		const fetched = controlledBreeds(`fetched-breeds-default-${++choiceNumber}`);
		const engine = createFormEngine({ elements: choiceElements, derivations: [fetched.registration, firstBreed] });
		const config = engine.validateForm({
			id: `choice-default-${choiceNumber}`,
			derivations: [fetched.entry, { $type: 'first-breed', id: 'first', inputs: { animal: 'animal' } }],
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						animal,
						{
							$type: 'select',
							id: 'breed',
							name: 'breed',
							label: 'Breed',
							options: { $from: 'breeds' },
							defaultValue: { $from: 'first' },
							rules: [{ $type: 'required' }],
						},
					],
				},
			],
		});
		const onSubmit = vi.fn((_values: unknown) => undefined);
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { animal: 'dog' },
			host: { focus: vi.fn() },
			onSubmit,
		});
		runtime.mount();
		return { runtime, onSubmit, calls: fetched.calls };
	};

	test('is waited for by a submit, which then submits it', async () => {
		const form = startChoice();
		const submitting = form.runtime.submit();
		expect(await settled(submitting)).toBe(false);
		form.calls[0]!.resolve();
		expect(await submitting).toBe('submitted');
		expect(form.onSubmit).toHaveBeenCalledWith({ animal: 'dog', breed: 'lab' }, expect.anything());
	});

	test('keeps the value it holds while the options it is judged by are pending', async () => {
		const form = startChoice();
		form.calls[0]!.resolve();
		await flush();
		form.runtime.container.setValue('animal', 'cat');
		expect(form.runtime.container.getValue('breed')).toBe('lab');
		expect(warn).not.toHaveBeenCalled();
		await flush();
		form.calls[1]!.resolve();
		await flush();
		expect(form.runtime.container.getValue('breed')).toBe('siamese');
		expect(warn).not.toHaveBeenCalled();
	});
});

describe('a read-only field bound to a derivation', () => {
	test('follows every change, is submitted and is validated by its rules', async () => {
		const form = startAsyncBound({
			elements: [age, prefilled({ readOnly: true, rules: [{ $type: 'max', value: 20 }] })],
			defaults: { age: 50 },
		});
		form.calls[0]!.resolve(15);
		await flush();
		expect(await form.runtime.submit()).toBe('submitted');
		expect(form.onSubmit).toHaveBeenLastCalledWith({ age: 50, years: 15 }, expect.anything());
		form.set('age', 40);
		const submitting = form.runtime.submit();
		await flush();
		form.calls[1]!.resolve(25);
		expect(await submitting).toBe('invalid');
		expect(form.value('years')).toBe(25);
	});
});
