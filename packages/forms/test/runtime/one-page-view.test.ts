import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { cardSpec, wizardSpec } from '@/recipes/built-in-specs';
import { createFormRuntime } from '@/runtime';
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
const probe = (id: string) => [{ id, $type: 'probe', triggers: ['form_submit'] }];

function setup($type: string) {
	seen.length = 0;
	const config = engine.validateForm({
		id: 'one-page',
		view: { $type },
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
		],
	});
	const host = { focus: vi.fn(), sync: vi.fn(), submitNatively: vi.fn() };
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({ engine, config, host, onSubmit });
	runtime.mount();
	return { runtime, host, onSubmit };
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

	test('the submit runs the actions of every step', async () => {
		const { runtime } = setup('card');
		runtime.container.setValue('email', 'a@b.c');
		runtime.container.setValue('street', 'Main 1');

		await runtime.submit();

		expect(seen).toEqual(['contact:form_submit', 'address:form_submit']);
	});

	test('a wizard view still submits one step at a time', async () => {
		const { runtime, onSubmit } = setup('wizard');
		runtime.container.setValue('email', 'a@b.c');
		runtime.container.setValue('street', 'Main 1');

		expect(await runtime.submit()).toBe('moved');
		expect(onSubmit).not.toHaveBeenCalled();
		expect(await runtime.submit()).toBe('submitted');
		expect(seen).toEqual(['address:form_submit']);
	});
});
