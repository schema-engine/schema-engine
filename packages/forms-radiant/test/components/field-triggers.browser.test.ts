import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import type { FormActionField } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

afterEach(() => document.body.replaceChildren());

const seen: Array<{ trigger: string; field: FormActionField | undefined }> = [];
beforeEach(() => {
	seen.length = 0;
});

const probe = {
	$type: 'probe',
	schema: z.object({}),
	metadata: { name: 'Probe' },
	execute: (context: { trigger: string; field?: FormActionField }) => {
		seen.push({ trigger: context.trigger, field: context.field });
		return { success: true };
	},
};
const engine = createRadiantFormEngine({ elements: schemaFormRegistrations, actions: [probe] });

async function mount(elements: Array<Record<string, unknown>>, triggers: string[]) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		id: 'field-triggers',
		steps: [{ id: 'main', title: 'Main', elements }],
		actions: [{ $type: 'probe', id: 'on-field', triggers }],
	});
	createRoot(host).render(FormRenderer({ config, engine, onSubmit: vi.fn() }));
	await expect.poll(() => host.querySelector('form')).toBeTruthy();
	await expect.poll(() => host.querySelector('input[name="email"]')).toBeTruthy();
	return host;
}

const email = { $type: 'input', id: 'email', name: 'email', label: 'Email' };
const name = { $type: 'input', id: 'name', name: 'name', label: 'Name' };

test('a field_commit entry runs once with the new value after the user edits a Radiant field and leaves it', async () => {
	const host = await mount([email, name], ['field_commit']);
	const input = host.querySelector<HTMLInputElement>('input[name="email"]')!;

	await userEvent.type(input, 'a@b.co');
	expect(seen).toEqual([]);
	await userEvent.tab();

	await expect.poll(() => seen.length).toBe(1);
	expect(seen[0]).toEqual({
		trigger: 'field_commit',
		field: { path: 'email', value: 'a@b.co', previous: undefined, valid: true, source: 'user' },
	});
	expect(document.activeElement).toBe(host.querySelector('input[name="name"]'));
});

test('a field_commit entry does not run for a field the user passed through without changing it', async () => {
	const host = await mount([email, name], ['field_commit']);

	await userEvent.click(host.querySelector<HTMLInputElement>('input[name="email"]')!);
	await userEvent.tab();
	await userEvent.tab();
	await new Promise((resolve) => setTimeout(resolve, 100));

	expect(seen).toEqual([]);
});

test('a field_focus entry runs once per visit with the source user', async () => {
	const host = await mount([email, name], ['field_focus']);

	await userEvent.click(host.querySelector<HTMLInputElement>('input[name="email"]')!);
	await userEvent.keyboard('ab');

	await expect.poll(() => seen.length).toBe(1);
	expect(seen[0]?.field).toMatchObject({ path: 'email', source: 'user', valid: undefined });
});

test('a failed submit moves focus to the first invalid field and a field_focus entry runs with the source program', async () => {
	const host = await mount([name, { ...email, rules: [{ $type: 'required' }] }], ['field_focus']);

	host.querySelector('form')!.requestSubmit();

	await expect.poll(() => seen.length).toBe(1);
	expect(seen[0]).toMatchObject({ trigger: 'field_focus', field: { path: 'email', source: 'program' } });
	expect(document.activeElement).toBe(host.querySelector('input[name="email"]'));
});
