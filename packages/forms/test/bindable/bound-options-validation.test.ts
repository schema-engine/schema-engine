import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import { resolveBoundProps } from '@/lib/bound-props';
import { createFormRuntime } from '@/runtime';
import { flush, spyOnWarnings } from '../derivations/async-fixtures';
import { animal, BREEDS, breedsOf, choiceElements, controlledBreeds } from './options';

const { warn } = spyOnWarnings();
let formNumber = 0;

const breed = (extra: Record<string, unknown> = {}) => ({
	$type: 'select',
	id: 'breed',
	name: 'breed',
	label: 'Breed',
	options: { $from: 'breeds' },
	...extra,
});

const startSync = (defaults: Record<string, unknown> = {}, elements: unknown[] = [breed()]) => {
	formNumber += 1;
	const engine = createFormEngine({ elements: choiceElements, derivations: [breedsOf] });
	const config = engine.validateForm({
		id: `breeds-sync-${formNumber}`,
		derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
		steps: [{ id: 'pet', title: 'Pet', elements: [animal, ...elements] }],
	});
	const runtime = createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });
	runtime.mount();
	return runtime;
};

const startAsync = (defaults: Record<string, unknown> = {}, elements: unknown[] = [breed()], extra = {}) => {
	formNumber += 1;
	const fetched = controlledBreeds();
	const engine = createFormEngine({ elements: choiceElements, derivations: [fetched.registration] });
	const config = engine.validateForm({
		id: `breeds-async-${formNumber}`,
		derivations: [{ ...fetched.entry, ...extra }],
		steps: [{ id: 'pet', title: 'Pet', elements: [animal, ...elements] }],
	});
	const runtime = createFormRuntime({ engine, config, defaults, host: { focus: vi.fn(), sync: vi.fn() } });
	runtime.mount();
	return { runtime, calls: fetched.calls };
};

const errorAt = (runtime: ReturnType<typeof startSync>, path: string) =>
	runtime.container.getSnapshot().errors[path]?.all.map(({ type }) => type);

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

describe('a select whose options a synchronous derivation answers', () => {
	test('accepts an option of the answer and refuses one it does not hold, as valueMismatch', async () => {
		const runtime = startSync({ animal: 'dog', breed: 'lab' });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
		runtime.container.setValue('breed', 'siamese');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		expect(errorAt(runtime, 'breed')).toEqual(['valueMismatch']);
	});

	test('keeps a selection the new list no longer holds, and refuses it when it is checked', async () => {
		const runtime = startSync({ animal: 'dog', breed: 'lab' });
		runtime.container.setValue('animal', 'cat');
		expect(runtime.container.getValue('breed')).toBe('lab');
		expect(runtime.container.getSnapshot().dirty.breed).toBeUndefined();
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		expect(errorAt(runtime, 'breed')).toEqual(['valueMismatch']);
		runtime.container.setValue('animal', 'dog');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
	});

	test('never writes the value, and never puts the list in the issue', async () => {
		const runtime = startSync({ animal: 'cat', breed: 'lab' });
		await runtime.container.validate(['breed']);
		const [issue] = runtime.container.getSnapshot().errors.breed?.all ?? [];
		expect(runtime.container.getValue('breed')).toBe('lab');
		expect(issue).toEqual({ type: 'valueMismatch', source: 'validation' });
	});

	test('refuses every selected value while its input is not filled in, since an idle result holds no option', async () => {
		const runtime = startSync({ breed: 'lab' });
		expect(runtime.getDerived('breeds')).toEqual({ status: 'idle', reason: 'absent' });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		expect(errorAt(runtime, 'breed')).toEqual(['valueMismatch']);
	});

	test('refuses the whole list of a multiple select when one item is dropped', async () => {
		const runtime = startSync({ animal: 'dog', breed: ['lab', 'pug'] }, [breed({ multiple: true })]);
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
		runtime.container.setValue('breed', ['lab', 'siamese']);
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		runtime.container.setValue('breed', ['lab']);
		runtime.container.setValue('animal', 'cat');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
	});

	test('skips an option the list marks disabled, as a literal list does', async () => {
		const { defineDerivation } = await import('@/derivations/define-derivation');
		const z = await import('zod/mini');
		const withDisabled = defineDerivation({
			$type: 'breeds-of',
			metadata: { name: 'Breeds' },
			schema: z.strictObject({}),
			input: z.strictObject({ animal: z.string() }),
			output: z.array(
				z.strictObject({ value: z.string(), label: z.string(), disabled: z.optional(z.boolean()) }),
			),
			derive: () => [
				{ value: 'lab', label: 'Labrador', disabled: true },
				{ value: 'pug', label: 'Pug' },
			],
		});
		formNumber += 1;
		const engine = createFormEngine({ elements: choiceElements, derivations: [withDisabled] });
		const config = engine.validateForm({
			id: `breeds-disabled-${formNumber}`,
			derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
			steps: [{ id: 'pet', title: 'Pet', elements: [animal, breed()] }],
		});
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { animal: 'dog', breed: 'lab' },
			host: { focus: vi.fn(), sync: vi.fn() },
		});
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
		runtime.container.setValue('breed', 'pug');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
	});

	test('is checked against its list when the form submits, and a dropped selection stops the submission', async () => {
		const onSubmit = vi.fn();
		formNumber += 1;
		const engine = createFormEngine({ elements: choiceElements, derivations: [breedsOf] });
		const config = engine.validateForm({
			id: `breeds-submit-${formNumber}`,
			derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
			steps: [{ id: 'pet', title: 'Pet', elements: [animal, breed()] }],
		});
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { animal: 'cat', breed: 'lab' },
			host: { focus: vi.fn(), sync: vi.fn() },
			onSubmit,
		});
		runtime.mount();
		expect(await runtime.submit()).toBe('invalid');
		expect(onSubmit).not.toHaveBeenCalled();
		runtime.container.setValue('breed', 'persian');
		expect(await runtime.submit()).toBe('submitted');
		expect(onSubmit).toHaveBeenCalledWith({ animal: 'cat', breed: 'persian' }, expect.anything());
	});
});

describe('a select whose options an asynchronous derivation answers', () => {
	test('keeps a restored value while the first list is on its way, and checks it when the list arrives', async () => {
		const { runtime, calls } = startAsync({ animal: 'dog', breed: 'lab' });
		expect(runtime.container.getValue('breed')).toBe('lab');
		runtime.getDerived('breeds');
		expect(calls).toHaveLength(1);
		const check = runtime.container.validate(['breed']);
		await flush();
		calls[0]!.resolve();
		expect((await check).outcome).toBe('passed');
	});

	test('waits for the list before a check, so a submission is judged by the list it settles on', async () => {
		const { runtime, calls } = startAsync({ animal: 'dog', breed: 'siamese' });
		runtime.getDerived('breeds');
		let outcome: string | undefined;
		void runtime.container.validate(['breed']).then((result) => (outcome = result.outcome));
		await flush();
		expect(outcome).toBeUndefined();
		calls[0]!.resolve();
		await flush();
		expect(outcome).toBe('invalid');
		expect(errorAt(runtime as never, 'breed')).toEqual(['valueMismatch']);
	});

	test('waits for the debounce of the derivation too', async () => {
		const { runtime, calls } = startAsync({ animal: 'dog', breed: 'lab' }, [breed()], { debounce: 300 });
		runtime.getDerived('breeds');
		expect(calls).toHaveLength(0);
		let outcome: string | undefined;
		void runtime.container.validate(['breed']).then((result) => (outcome = result.outcome));
		await vi.advanceTimersByTimeAsync(299);
		expect(outcome).toBeUndefined();
		await vi.advanceTimersByTimeAsync(1);
		expect(calls).toHaveLength(1);
		calls[0]!.resolve();
		await flush();
		expect(outcome).toBe('passed');
	});

	test('does not wait for a derivation that a hidden field alone reads', async () => {
		const { runtime } = startAsync({ animal: 'dog', note: 'x' }, [
			breed({ constraints: [{ $type: 'hide', field: 'animal', operator: 'equals', value: 'dog' }] }),
			{ $type: 'input', name: 'note', label: 'Note' },
		]);
		runtime.getDerived('breeds');
		expect((await runtime.container.validate()).outcome).toBe('passed');
	});

	test('does not wait for a derivation only an unrelated field is checked beside', async () => {
		const { runtime } = startAsync({ animal: 'dog', breed: 'lab', note: 'x' }, [
			breed(),
			{ $type: 'input', name: 'note', label: 'Note' },
		]);
		runtime.getDerived('breeds');
		expect((await runtime.container.validate(['note'])).outcome).toBe('passed');
	});

	test('refuses every selected value while the list failed and held no answer, and checks against the last good list otherwise', async () => {
		const { runtime, calls } = startAsync({ animal: 'dog', breed: 'lab' });
		runtime.getDerived('breeds');
		calls[0]!.reject(new Error('down'));
		await flush();
		expect(runtime.getDerived('breeds')).toMatchObject({ status: 'error', value: undefined });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');

		runtime.container.setValue('animal', 'cat');
		runtime.getDerived('breeds');
		calls[1]!.resolve();
		await flush();
		runtime.container.setValue('breed', 'siamese');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');

		runtime.container.setValue('animal', 'dog');
		runtime.getDerived('breeds');
		calls[2]!.reject(new Error('down again'));
		await flush();
		expect(runtime.getDerived('breeds')).toMatchObject({ status: 'error', value: [...BREEDS.cat] });
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
		runtime.container.setValue('breed', 'lab');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('invalid');
	});

	test('submits only once the list is there, and refuses a selection the list does not hold', async () => {
		const { runtime, calls } = startAsync({ animal: 'dog', breed: 'siamese' });
		runtime.getDerived('breeds');
		const submitting = runtime.submit();
		await flush();
		expect(runtime.getSnapshot().submission.status).toBe('validating');
		calls[0]!.resolve();
		expect(await submitting).toBe('invalid');
		expect(errorAt(runtime as never, 'breed')).toEqual(['valueMismatch']);
	});
});

describe('a field whose list arrives or changes', () => {
	test('is checked again when the user has been in it, so the selection the new list drops is shown at once', async () => {
		const runtime = startSync({ animal: 'dog', breed: 'lab' });
		runtime.container.focus('breed', { source: 'user' });
		runtime.container.blur('breed');
		await flush();
		expect(errorAt(runtime, 'breed')).toBeUndefined();
		runtime.container.setValue('animal', 'cat');
		await flush();
		expect(errorAt(runtime, 'breed')).toEqual(['valueMismatch']);
		runtime.container.setValue('animal', 'dog');
		await flush();
		expect(errorAt(runtime, 'breed')).toBeUndefined();
	});

	test('is left alone while the user has not been in it and it shows no error', async () => {
		const runtime = startSync({ animal: 'dog', breed: 'lab' });
		runtime.container.setValue('animal', 'cat');
		await flush();
		expect(errorAt(runtime, 'breed')).toBeUndefined();
	});

	test('is checked again when an asynchronous list arrives', async () => {
		const { runtime, calls } = startAsync({ animal: 'dog', breed: 'lab' });
		runtime.container.focus('breed', { source: 'user' });
		runtime.container.blur('breed');
		runtime.getDerived('breeds');
		await flush();
		calls[0]!.resolve();
		await flush();
		expect(errorAt(runtime as never, 'breed')).toBeUndefined();
		runtime.container.setValue('animal', 'cat');
		runtime.getDerived('breeds');
		await flush();
		calls[1]!.resolve();
		await flush();
		expect(errorAt(runtime as never, 'breed')).toEqual(['valueMismatch']);
	});
});

describe('the list a renderer shows and a check judges by', () => {
	/** A list for a dog, and for a cat an answer that is no list, which only the key's schema refuses. */
	const loose = defineDerivation({
		$type: 'loose-breeds',
		metadata: { name: 'Breeds, or not' },
		schema: z.strictObject({}),
		input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
		output: z.unknown(),
		derive: ({ inputs }) => (inputs.animal === 'dog' ? [...BREEDS.dog] : 'no list'),
	});

	test('are the same when a later answer is refused before the element was first rendered', async () => {
		const engine = createFormEngine({ elements: choiceElements, derivations: [loose] });
		const config = engine.validateForm({
			id: 'breeds-loose',
			derivations: [{ $type: 'loose-breeds', id: 'breeds', inputs: { animal: 'animal' } }],
			steps: [{ id: 'pet', title: 'Pet', elements: [animal, breed()] }],
		});
		const host = { focus: vi.fn(), sync: vi.fn() };
		const runtime = createFormRuntime({ engine, config, defaults: { animal: 'dog', breed: 'lab' }, host });
		runtime.mount();
		await expect(runtime.container.validate(['breed'])).resolves.toEqual({ outcome: 'passed' });
		runtime.container.setValue('animal', 'cat');
		await flush();
		await expect(runtime.container.validate(['breed'])).resolves.toEqual({ outcome: 'passed' });
		const element = config.steps[0]!.elements[1] as unknown as Record<string, unknown>;
		expect(resolveBoundProps(engine, element, runtime.getDerived).options).toEqual(BREEDS.dog);
	});
});

describe('the values a runtime starts from and carries for a bound choice', () => {
	const carried = (breeds: unknown) => {
		const engine = createFormEngine({ elements: choiceElements, derivations: [breedsOf] });
		const form = (extra: Record<string, unknown>) =>
			engine.validateForm({
				id: 'breeds-carry',
				derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
				steps: [{ id: 'pet', title: 'Pet', elements: [animal, breed(extra)] }],
			});
		const host = { focus: vi.fn(), sync: vi.fn() };
		const first = createFormRuntime({ engine, config: form({}), defaults: { animal: 'dog' }, host });
		first.mount();
		first.container.setValue('breed', breeds);
		const second = createFormRuntime({
			engine,
			config: form({ label: 'Which breed' }),
			defaults: { animal: 'dog' },
			host,
			previous: first,
		});
		second.mount();
		return second;
	};

	test('keep a start value no list holds, whatever the list will be', () => {
		const runtime = startSync({ animal: 'dog', breed: 'unknown-breed' });
		expect(runtime.container.getValue('breed')).toBe('unknown-breed');
	});

	test('carry what the user chose into a form with a changed config, for the list to judge', async () => {
		const runtime = carried('pug');
		expect(runtime.container.getValue('breed')).toBe('pug');
		expect((await runtime.container.validate(['breed'])).outcome).toBe('passed');
		expect(carried('yeti').container.getValue('breed')).toBe('yeti');
	});
});
