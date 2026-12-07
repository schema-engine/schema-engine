import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { cardSpec, wizardSpec } from '@/recipes/built-in-specs';
import { createFormRuntime } from '@/runtime';
import { getRenderableSteps } from '@/lib/form-view';
import { getViewRecipe } from '@/recipes/view-model';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

const seen: string[] = [];
const engine = createFormEngine({
	elements: [
		defineInput({
			value: anyValue,
			$type: 'input',
			schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
			metadata: { name: 'Input', category: 'input' },
			render: (_props: Record<string, unknown>) => null,
		}),
	],
	recipes: [defineFormRecipe(cardSpec, { shell: null, slots: {} }), defineFormRecipe(wizardSpec, { slots: {} })],
	actions: [
		{
			$type: 'probe',
			schema: z.object({}),
			metadata: { name: 'Probe' },
			execute: async (context: { trigger: string; config: { id: string } }) => {
				seen.push(`${context.config.id}:${context.trigger}`);
				return { success: true };
			},
		},
	],
});

const required = [{ $type: 'required' }];
const probe = (id: string) => [{ id, $type: 'probe', triggers: ['form_mount', 'form_submit'] }];
const seenFor = (trigger: string) => seen.filter((entry) => entry.endsWith(`:${trigger}`));

function setup($type: string | undefined) {
	seen.length = 0;
	const config = engine.validateForm({
		id: 'one-page',
		...($type && { view: { $type } }),
		actions: probe('form'),
		steps: [
			{
				id: 'contact',
				title: 'Contact',
				elements: [{ $type: 'input', name: 'email', rules: required }],
				actions: probe('contact'),
			},
			{
				id: 'address',
				title: 'Address',
				elements: [{ $type: 'input', name: 'street', rules: required }],
				actions: probe('address'),
			},
			{
				id: 'extra',
				title: 'Extra',
				constraints: [{ field: 'email', operator: 'equals', value: 'more', $type: 'show' }],
				elements: [{ $type: 'input', name: 'note', rules: required }],
				actions: probe('extra'),
			},
		],
	});
	const host = { focus: vi.fn(), sync: vi.fn(), submitNatively: vi.fn() };
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({ engine, config, host, onSubmit });
	runtime.mount();
	return { runtime, host, onSubmit, config };
}

describe('a form whose view is a single-step recipe shows every step on one page', () => {
	test('one submit validates and submits every step', async () => {
		const { runtime, onSubmit } = setup('card');
		runtime.container.setValue('email', 'a@b.c');
		runtime.container.setValue('street', 'Main 1');

		expect(await runtime.submit()).toBe('submitted');
		expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.c', street: 'Main 1' }, expect.anything());
	});

	test('an invalid submit focuses the fields in error on every step and stays on the first step', async () => {
		const { runtime, host, onSubmit } = setup('card');

		expect(await runtime.submit()).toBe('invalid');
		expect(Object.keys(runtime.container.getSnapshot().errors)).toEqual(['email', 'street']);
		expect(host.focus).toHaveBeenLastCalledWith(['email', 'street']);
		expect(runtime.getSnapshot().current).toBe('contact');
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test('an invalid submit with an error on a later step only focuses it and does not move there', async () => {
		const { runtime, host } = setup('card');
		runtime.container.setValue('email', 'a@b.c');

		expect(await runtime.submit()).toBe('invalid');
		expect(host.focus).toHaveBeenLastCalledWith(['street']);
		expect(runtime.getSnapshot().current).toBe('contact');
	});

	test("the mount runs the form's actions and those of every active step, not a skipped one", async () => {
		setup('card');

		await vi.waitFor(() => expect(seenFor('form_mount')).toHaveLength(3));
		expect(seenFor('form_mount')).toEqual(['form:form_mount', 'contact:form_mount', 'address:form_mount']);
	});

	test('the submit runs the actions of every step', async () => {
		const { runtime } = setup('card');
		runtime.container.setValue('email', 'a@b.c');
		runtime.container.setValue('street', 'Main 1');

		await runtime.submit();

		expect(seenFor('form_submit')).toEqual(['form:form_submit', 'contact:form_submit', 'address:form_submit']);
	});

	test('a wizard view still submits one step at a time', async () => {
		const { runtime, onSubmit } = setup('wizard');
		runtime.container.setValue('email', 'a@b.c');
		runtime.container.setValue('street', 'Main 1');

		expect(await runtime.submit()).toBe('moved');
		expect(onSubmit).not.toHaveBeenCalled();
		expect(await runtime.submit()).toBe('submitted');
		expect(seenFor('form_submit')).toEqual(['form:form_submit', 'address:form_submit']);
	});
});

describe('a form with no view walks its steps one at a time', () => {
	test("submit acts as Next before the last step and runs only the current step's actions", async () => {
		const { runtime, onSubmit, config } = setup(undefined);
		runtime.container.setValue('email', 'a@b.c');
		runtime.container.setValue('street', 'Main 1');

		expect(config.view).toBeUndefined();
		expect(await runtime.submit()).toBe('moved');
		expect(onSubmit).not.toHaveBeenCalled();
		expect(await runtime.submit()).toBe('submitted');
		expect(seenFor('form_submit')).toEqual(['form:form_submit', 'address:form_submit']);
	});

	test.each([['card'], ['wizard'], [undefined]])(
		'the runtime submits with one press exactly when the renderers paint every step (view %s)',
		async ($type) => {
			const { runtime, config } = setup($type);
			runtime.container.setValue('email', 'a@b.c');
			runtime.container.setValue('street', 'Main 1');
			const painted = getRenderableSteps(config, runtime.getSnapshot().current, getViewRecipe(engine, config));

			expect(await runtime.submit()).toBe(painted.length > 1 ? 'submitted' : 'moved');
		},
	);
});
