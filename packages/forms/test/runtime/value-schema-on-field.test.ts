import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { validateFormValues } from '@/engine/value-validation';
import { createDebounceScope } from '@/lib/debounce';
import { logger } from '@/lib/logger';
import { createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { ArrayElementContract, MaskedInputElementContract } from '@/default-elements';

/** A field whose contract refines its text: an international number starts with `+`. */
const dial = defineInput({
	$type: 'dial',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('dial') }),
	metadata: { name: 'Dial', category: 'input' },
	value: () =>
		z.string().check(
			z.superRefine((value, ctx) => {
				if (!value.startsWith('+'))
					ctx.addIssue({ code: 'custom', input: value, message: 'Start with +', params: { prefix: '+' } });
			}),
		),
	render: () => null,
});

/** A field whose value schema cannot run. */
const broken = defineInput({
	$type: 'broken',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('broken') }),
	metadata: { name: 'Broken', category: 'input' },
	value: () => ({
		'~standard': {
			version: 1 as const,
			vendor: 'test',
			validate: (): never => {
				throw new Error('no schema here');
			},
		},
	}),
	render: () => null,
});

const engine = createFormEngine({
	elements: [
		dial,
		broken,
		{ ...ArrayElementContract, render: () => null },
		{ ...MaskedInputElementContract, render: () => null },
	],
});

function setup(elements: readonly Record<string, unknown>[], validationMode = 'onBlur') {
	const config = engine.validateForm({
		id: 'call',
		validationMode,
		steps: [{ id: 'main', title: 'Main', elements }],
	});
	const focus = vi.fn();
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({ engine, config, host: { focus }, onSubmit });
	runtime.mount();
	return { runtime, container: runtime.container, focus, onSubmit, config };
}

const refused = { type: 'valueMismatch', source: 'validation', params: { prefix: '+' } };

afterEach(() => vi.restoreAllMocks());

describe("a field's value schema runs with its rules", () => {
	test('a contract refine is the field error after a blur, with its params and no message', async () => {
		const { container } = setup([{ $type: 'dial', name: 'phone' }]);

		container.focus('phone', { source: 'user' });
		container.setValue('phone', '4930');
		container.blur('phone');

		await vi.waitFor(() => expect(container.getSnapshot().errors.phone).toMatchObject(refused));
		expect(container.getSnapshot().errors.phone?.all).toHaveLength(1);
		expect(container.getSnapshot().errors.phone).not.toHaveProperty('message');
	});

	test("the value schema's text never becomes the issue's message, so the form's formatter words it", async () => {
		const { container } = setup([{ $type: 'masked-input', name: 'm', mask: '00-00' }], 'onSubmit');
		container.setValue('m', '12-3');

		await container.submit();

		const error = container.getSnapshot().errors.m;
		expect(error).toMatchObject({ type: 'valueMismatch', source: 'validation', params: { mask: '00-00' } });
		expect(error).not.toHaveProperty('message');
		expect(error?.all.map((issue) => issue.message)).toEqual([undefined]);
	});

	test('a contract refine fails the submit as invalid, at the field, which is focused, and onSubmit never runs', async () => {
		const { runtime, container, focus, onSubmit } = setup([{ $type: 'dial', name: 'phone' }], 'onSubmit');
		container.setValue('phone', '4930');

		expect(await runtime.submit()).toBe('invalid');

		expect(container.getSnapshot().errors.phone).toMatchObject(refused);
		expect(container.getSnapshot().errors.phone).not.toHaveProperty('message');
		expect(focus).toHaveBeenCalledWith(['phone']);
		expect(runtime.getSnapshot().submission).toMatchObject({ status: 'idle', failures: [] });
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('a value the refine accepts submits', async () => {
		const { runtime, container, onSubmit } = setup([{ $type: 'dial', name: 'phone' }]);
		container.setValue('phone', '+4930');

		expect(await runtime.submit()).toBe('submitted');

		expect(onSubmit).toHaveBeenCalledWith({ phone: '+4930' }, expect.anything());
	});

	test('an optional field left empty skips the value schema', async () => {
		const { runtime, container } = setup([{ $type: 'dial', name: 'phone' }]);
		container.setValue('phone', '');

		expect(await runtime.submit()).toBe('submitted');
	});

	test('a required field left empty reports required alone, not the value schema too', async () => {
		const { runtime, container } = setup([{ $type: 'dial', name: 'phone', rules: [{ $type: 'required' }] }]);
		container.setValue('phone', '');

		expect(await runtime.submit()).toBe('invalid');

		expect(container.getSnapshot().errors.phone?.all.map(({ type }) => type)).toEqual(['required']);
	});

	test('a rule that refuses the value is the one error; the value schema reports once the rules pass', async () => {
		const { runtime, container } = setup([
			{ $type: 'dial', name: 'phone', rules: [{ $type: 'minLength', value: 6 }] },
		]);
		container.setValue('phone', '49');

		expect(await runtime.submit()).toBe('invalid');
		expect(container.getSnapshot().errors.phone?.all.map(({ type }) => type)).toEqual(['minLength']);

		container.setValue('phone', '493012');
		expect(await runtime.submit()).toBe('invalid');
		expect(container.getSnapshot().errors.phone?.all.map(({ type }) => type)).toEqual(['valueMismatch']);
	});

	test('a warning does not hold the value schema back, and comes first', async () => {
		const { runtime, container } = setup([
			{ $type: 'dial', name: 'phone', rules: [{ $type: 'minLength', value: 6, severity: 'warning' }] },
		]);
		container.setValue('phone', '49');

		expect(await runtime.submit()).toBe('invalid');

		expect(container.getSnapshot().errors.phone).toMatchObject(refused);
		expect(container.getSnapshot().warnings.phone?.type).toBe('minLength');
	});

	test('a value schema that cannot run is no field error: the submit fails at form level', async () => {
		vi.spyOn(logger, 'error').mockImplementation(() => logger);
		const { runtime, container } = setup([{ $type: 'broken', name: 'thing' }]);
		container.setValue('thing', 'x');

		expect(await runtime.submit()).toBe('failed');

		expect(container.getSnapshot().errors.thing).toBeUndefined();
		expect(runtime.getSnapshot().submission.failures).toMatchObject([{ type: 'validationFailed' }]);
	});

	test('what no field holds, a list that is not a list, still fails the submission at form level', async () => {
		vi.spyOn(logger, 'error').mockImplementation(() => logger);
		const { runtime, container } = setup([
			{ $type: 'arrayElements', name: 'phones', elements: [{ $type: 'dial', name: 'phone' }] },
		]);
		container.setValue('phones', 'none');

		expect(await runtime.submit()).toBe('failed');

		expect(runtime.getSnapshot().submission.failures).toEqual([
			{ type: 'valueMismatch', source: 'submission', params: { path: 'phones' } },
		]);
	});

	test('validateFormValues, as a server runs it, reports the refine at the field', async () => {
		const { config } = setup([{ $type: 'dial', name: 'phone' }]);

		const outcome = await validateFormValues({
			steps: config.steps,
			values: { phone: '4930' },
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		});

		expect(outcome.issues.phone).toEqual([{ type: 'valueMismatch', params: { prefix: '+' }, severity: 'error' }]);
	});
});
