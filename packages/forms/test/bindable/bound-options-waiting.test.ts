import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { createRuntimeContainer } from '@/state-container/create-form-state-container';
import { BaseFieldSchema } from '@/schemas/base-field';
import { FormValidationFailure } from '@/engine/value-validation';
import { defineInput } from '@/types';
import { flush, spyOnWarnings } from '../derivations/async-fixtures';
import { animal, choiceElements, controlledBreeds, breedsOf } from './options';

spyOnWarnings();
let formNumber = 0;

/** An input whose value declaration throws once it is given a list, as a mistake in an app's own element would. */
const picky = defineInput({
	$type: 'picky',
	metadata: { name: 'Picky', category: 'input' },
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('picky'),
		options: z._default(z.array(z.strictObject({ value: z.string(), label: z.string() })), []),
	}),
	bindable: ['options'],
	value: ({ options }) => {
		if (options?.length) throw new Error('secret-detail');
		return z.string();
	},
	render: () => null,
});

const breed = (extra: Record<string, unknown> = {}) => ({
	$type: 'select',
	id: 'breed',
	name: 'breed',
	label: 'Breed',
	options: { $from: 'breeds' },
	...extra,
});

interface Setup {
	readonly defaults?: Record<string, unknown>;
	readonly elements?: unknown[];
	readonly entry?: Record<string, unknown>;
	readonly derivations?: readonly Record<string, unknown>[];
	readonly mount?: boolean;
}

/** The outcome of `check` once it has one, which a test reads without waiting for it. */
const outcomeOf = (check: Promise<{ readonly outcome: string }>) => {
	const seen: { outcome?: string } = {};
	void check.then(({ outcome }) => (seen.outcome = outcome));
	return seen;
};

/** A form whose breeds are asked of a server the test answers, or looked up with `sync`. */
const start = (
	{ defaults = {}, elements = [breed()], entry = {}, derivations, mount = true }: Setup = {},
	sync = false,
) => {
	formNumber += 1;
	const fetched = controlledBreeds();
	const engine = createFormEngine({
		elements: [...choiceElements, picky],
		derivations: [sync ? breedsOf : fetched.registration],
	});
	const listed = sync ? { $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } } : fetched.entry;
	const config = engine.validateForm({
		id: `waiting-${formNumber}`,
		derivations: derivations ?? [{ ...listed, ...entry }],
		steps: [{ id: 'pet', title: 'Pet', elements: [animal, ...elements] }],
	});
	const runtime = createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });
	const stop = mount ? runtime.mount() : () => {};
	const { container } = runtime;
	const errorAt = (path: string) => container.getSnapshot().errors[path]?.all.map(({ type }) => type);
	const visit = (path: string) => {
		container.focus(path, { source: 'user' });
		container.blur(path);
	};
	return { runtime, container, calls: fetched.calls, stop, errorAt, visit };
};

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('a check that waits for a list', () => {
	test('is overtaken when the form is reset', async () => {
		const { runtime, container, errorAt } = start({ defaults: { animal: 'dog', breed: 'lab' } });
		runtime.getDerived('breeds');
		const seen = outcomeOf(container.validate(['breed']));
		await flush();
		container.reset();
		await flush();
		expect(seen.outcome).toBe('overtaken');
		expect(errorAt('breed')).toBeUndefined();
	});

	test('stops waiting when the input is cleared before a debounced derivation ran', async () => {
		const { runtime, container, calls } = start({
			defaults: { animal: 'dog', breed: 'lab' },
			entry: { debounce: 300 },
		});
		runtime.getDerived('breeds');
		const seen = outcomeOf(container.validate(['breed']));
		await vi.advanceTimersByTimeAsync(100);
		container.setValue('animal', '');
		await vi.advanceTimersByTimeAsync(1000);
		expect(calls).toHaveLength(0);
		expect(seen.outcome).toBe('invalid');
	});

	test('stops waiting when the field is hidden meanwhile', async () => {
		const { runtime, container } = start({
			defaults: { animal: 'dog', breed: 'lab' },
			elements: [
				breed({ constraints: [{ $type: 'hide', field: 'note', operator: 'equals', value: 'x' }] }),
				{ $type: 'input', name: 'note', label: 'Note' },
			],
		});
		runtime.getDerived('breeds');
		const seen = outcomeOf(container.validate(['breed']));
		await flush();
		container.setValue('note', 'x');
		await flush();
		expect(seen.outcome).toBe('passed');
	});

	test('waits for the list asked anew when the field is hidden and shown before the check resumes', async () => {
		const { runtime, container, calls } = start({
			defaults: { animal: 'dog', breed: 'siamese' },
			elements: [
				breed({ constraints: [{ $type: 'hide', field: 'note', operator: 'equals', value: 'x' }] }),
				{ $type: 'input', name: 'note', label: 'Note' },
			],
		});
		runtime.getDerived('breeds');
		const checked = container.checkValidity(['breed']);
		await flush();

		container.setValue('note', 'x');
		container.setValue('note', '');
		runtime.getDerived('breeds');
		calls[0]!.reject(new DOMException('aborted', 'AbortError'));
		await flush();
		calls[1]!.resolve();

		await expect(checked).resolves.toBe(false);
	});

	test('is overtaken when the runtime unmounts, and records nothing against the value', async () => {
		const { runtime, container, stop, errorAt } = start({ defaults: { animal: 'dog', breed: 'lab' } });
		runtime.getDerived('breeds');
		const seen = outcomeOf(container.validate(['breed']));
		await flush();
		stop();
		await flush();
		expect(seen.outcome).toBe('overtaken');
		expect(errorAt('breed')).toBeUndefined();
	});

	test('cannot be made before the runtime mounts, which is not a refusal of the value', async () => {
		const { container, errorAt } = start({ defaults: { animal: 'dog', breed: 'lab' }, mount: false });
		await expect(container.validate(['breed'])).resolves.toEqual({ outcome: 'overtaken' });
		await expect(container.submit()).resolves.toMatchObject({ outcome: 'overtaken' });
		await expect(container.checkValidity(['breed'])).resolves.toBe(false);
		expect(errorAt('breed')).toBeUndefined();
	});

	test('does not start for an optional field that holds nothing', async () => {
		const { runtime, container } = start({ defaults: { animal: 'dog' } });
		runtime.getDerived('breeds');
		const seen = outcomeOf(container.validate(['breed']));
		await flush();
		expect(seen.outcome).toBe('passed');
	});

	test('passes an optional empty field while the list is idle, which refuses only a selected value', async () => {
		const { container } = start({}, true);
		await expect(container.validate(['breed'])).resolves.toEqual({ outcome: 'passed' });
		container.setValue('breed', 'lab');
		await expect(container.validate(['breed'])).resolves.toEqual({ outcome: 'invalid' });
	});
});

describe('a value declaration that throws for a list', () => {
	const elements = [{ $type: 'picky', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } }];

	test('fails the check as a rule that cannot run does', async () => {
		const { container } = start({ defaults: { animal: 'dog', breed: 'lab' }, elements }, true);
		await expect(container.validate(['breed'])).rejects.toBeInstanceOf(FormValidationFailure);
	});

	test('fails a check that waited for the list too', async () => {
		const { runtime, container, calls } = start({ defaults: { animal: 'dog', breed: 'lab' }, elements });
		runtime.getDerived('breeds');
		const check = container.validate(['breed']);
		const failed = expect(check).rejects.toBeInstanceOf(FormValidationFailure);
		await flush();
		calls[0]!.resolve();
		await failed;
	});

	test('is reported without the thrown error when the field is checked again on its own', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { runtime, calls, visit } = start({ defaults: { animal: 'dog', breed: 'lab' }, elements });
		visit('breed');
		runtime.getDerived('breeds');
		await flush();
		calls[0]!.resolve();
		await flush();
		expect(logged).toHaveBeenCalled();
		const details = logged.mock.calls.flat();
		expect(details.some((detail) => typeof detail !== 'string')).toBe(false);
		expect(details.join(' ')).not.toContain('secret-detail');
	});
});

describe('a list that changes while a check runs', () => {
	const other = {
		$type: 'select',
		name: 'other',
		label: 'Other',
		options: [
			{ value: 'dog', label: 'Dog' },
			{ value: 'cat', label: 'Cat' },
		],
	};
	const second = { $type: 'select', id: 'second', name: 'second', label: 'Second', options: { $from: 'others' } };
	const two = [
		{ $type: 'fetched-breeds', id: 'breeds', inputs: { animal: 'animal' } },
		{ $type: 'fetched-breeds', id: 'others', inputs: { animal: 'other' } },
	];

	/** Two bound fields whose first list is answered and whose second is still on its way. */
	const startTwo = async (breedValue: string, secondValue: string) => {
		const form = start({
			defaults: { animal: 'dog', other: 'dog', breed: breedValue, second: secondValue },
			elements: [other, breed(), second],
			derivations: two,
		});
		form.runtime.getDerived('breeds');
		form.runtime.getDerived('others');
		await flush();
		form.calls[0]!.resolve();
		await flush();
		return form;
	};

	test('does not let a check pass against the list it replaced', async () => {
		const { runtime, container, calls, errorAt } = await startTwo('lab', 'lab');
		const seen = outcomeOf(container.validate(['breed', 'second']));
		await flush();
		container.setValue('animal', 'cat');
		runtime.getDerived('breeds');
		await flush();
		calls[2]!.resolve();
		await flush();
		calls[1]!.resolve();
		await flush();
		expect(seen.outcome).toBe('invalid');
		expect(errorAt('breed')).toEqual(['valueMismatch']);
	});

	test('does not judge by a list that is being asked for again when the check ends', async () => {
		const { runtime, container, calls, errorAt } = await startTwo('lab', 'lab');
		const seen = outcomeOf(container.validate(['breed', 'second']));
		await flush();
		container.setValue('animal', 'cat');
		runtime.getDerived('breeds');
		await flush();
		calls[1]!.resolve();
		await flush();
		expect(seen.outcome).toBeUndefined();
		calls[2]!.resolve();
		await flush();
		expect(seen.outcome).toBe('invalid');
		expect(errorAt('breed')).toEqual(['valueMismatch']);
	});

	test('checks again a field whose list was replaced while a check of the form itself ran', async () => {
		const engine = createFormEngine({ elements: choiceElements });
		const text = (name: string) => ({ $type: 'input', id: name, name, label: name });
		const config = engine.validateForm({
			id: 'replaced-while-running',
			steps: [{ id: 'one', title: 'One', elements: [text('first'), text('second')] }],
		});
		let first: z.ZodMiniType = z.literal('a');
		let second: z.ZodMiniType | undefined;
		const answered = Promise.withResolvers<z.ZodMiniType>();
		const { container, internals } = createRuntimeContainer(
			{ config, registry: engine.validations, defaults: { first: 'a', second: 'b' } },
			{
				now: (_, path) => (path === 'first' ? first : (second ?? 'pending')),
				settled: async (_, path) => (path === 'first' ? first : (second ?? answered.promise)),
			},
		);
		const checked = internals.recheck(['first', 'second']);
		await flush();
		first = z.literal('z');
		second = z.string();
		answered.resolve(second);
		await checked;
		await flush();
		expect(container.getSnapshot().errors.first?.all.map(({ type }) => type)).toEqual(['valueMismatch']);
	});

	test('checks a field against the value schema answered for it, and nothing for a field with none', async () => {
		const engine = createFormEngine({ elements: choiceElements });
		const text = (name: string) => ({ $type: 'input', id: name, name, label: name });
		const config = engine.validateForm({
			id: 'answered-schema',
			steps: [{ id: 'one', title: 'One', elements: [text('name'), text('nickname')] }],
		});
		const only = (path: string) => (path === 'name' ? z.literal('Ada') : undefined);
		const { container } = createRuntimeContainer(
			{ config, registry: engine.validations, defaults: { name: 'Grace', nickname: 'g' } },
			{ now: (_, path) => only(path), settled: async (_, path) => only(path) },
		);

		await expect(container.checkValidity(['name'])).resolves.toBe(false);
		await expect(container.checkValidity(['nickname'])).resolves.toBe(true);
		container.setValue('name', 'Ada');
		await expect(container.checkValidity(['name'])).resolves.toBe(true);
	});

	test('settles a submission though the declaration of a checked field throws on the list that replaced its own', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const engine = createFormEngine({ elements: choiceElements });
		const text = (name: string) => ({ $type: 'input', id: name, name, label: name });
		const config = engine.validateForm({
			id: 'throws-while-running',
			steps: [{ id: 'one', title: 'One', elements: [text('first'), text('second')] }],
		});
		const answered = Promise.withResolvers<z.ZodMiniType>();
		let replaced = false;
		let second: z.ZodMiniType | undefined;
		const first = z.literal('a');
		const { container } = createRuntimeContainer(
			{ config, registry: engine.validations, defaults: { first: 'a', second: 'b' } },
			{
				now: (_, path) => {
					if (path === 'second') return second ?? 'pending';
					if (replaced) throw new Error('secret-detail');
					return first;
				},
				settled: async (_, path) => {
					if (path === 'second') return second ?? answered.promise;
					if (replaced) throw new Error('secret-detail');
					return first;
				},
			},
		);
		const submitting = expect(container.submit()).rejects.toBeInstanceOf(FormValidationFailure);
		await flush();
		replaced = true;
		second = z.string();
		answered.resolve(second);
		await submitting;
		expect(Object.keys(container.getSnapshot().validating)).toEqual([]);
		replaced = false;
		await expect(container.validate()).resolves.toEqual({ outcome: 'passed' });
		expect(logged.mock.calls.flat().join(' ')).not.toContain('secret-detail');
	});

	test('passes a submission of values whose list arrives for a field the user has been in', async () => {
		const { runtime, container, calls, visit } = start({ defaults: { animal: 'dog', breed: 'lab' } });
		visit('breed');
		runtime.getDerived('breeds');
		await flush();
		calls[0]!.resolve();
		await flush();
		const submitting = container.submit({ values: { animal: 'cat', breed: 'siamese' } });
		await flush();
		calls[1]!.resolve();
		await expect(submitting).resolves.toMatchObject({ outcome: 'passed' });
	});

	test('shows what the new list refuses when the submission it overtook is over', async () => {
		const { runtime, container, calls, visit, errorAt } = await startTwo('lab', 'lab');
		visit('breed');
		await flush();
		const submitting = container.submit({ values: { animal: 'dog', other: 'dog', breed: 'lab', second: 'lab' } });
		await flush();
		container.setValue('animal', 'cat');
		runtime.getDerived('breeds');
		await flush();
		calls[2]!.resolve();
		await flush();
		calls[1]!.resolve();
		await expect(submitting).resolves.toMatchObject({ outcome: 'overtaken' });
		await flush();
		expect(errorAt('breed')).toEqual(['valueMismatch']);
	});
});

describe('which fields a changed list checks again', () => {
	test('includes a field that shows an error though the user was never in it', async () => {
		const { container, errorAt } = start({ defaults: { animal: 'cat', breed: 'lab' } }, true);
		await container.validate(['breed']);
		expect(errorAt('breed')).toEqual(['valueMismatch']);
		container.setValue('animal', 'dog');
		await flush();
		expect(errorAt('breed')).toBeUndefined();
	});

	test('includes a field inside a container the user has been in', async () => {
		const { container, errorAt, visit } = start(
			{ defaults: { animal: 'dog', pet: { breed: 'lab' } }, elements: [breed({ name: 'pet.breed' })] },
			true,
		);
		visit('pet');
		await flush();
		container.setValue('animal', 'cat');
		await flush();
		expect(errorAt('pet.breed')).toEqual(['valueMismatch']);
	});
});
