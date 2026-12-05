import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import { RuiFieldError } from '@ecopages/radiant-ui/field';
import { RuiInput } from '@ecopages/radiant-ui/input';
import { RuiLabel } from '@ecopages/radiant-ui/label';
import { BaseFieldSchema, defineInput } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormField } from '@/elements/form-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { logger } from '@/lib/logger';

afterEach(() => document.body.replaceChildren());

/** A control that declares a number and writes the text of a native input, which the runtime reports as a mismatch. */
const count = defineInput({
	$type: 'count',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('count') }),
	metadata: { name: 'Count', category: 'input' },
	value: () => z.number(),
	render: (config) =>
		FormField({
			children: [
				RuiLabel({ htmlFor: config.id, children: config.label }),
				RuiInput({ id: config.id, name: config.name }),
				RuiFieldError({}),
			],
		}),
});

const seen: Array<{ trigger: string; invalid: readonly string[] | undefined }> = [];
const probe = {
	$type: 'probe',
	schema: z.object({}),
	metadata: { name: 'Probe' },
	execute: (context: { trigger: string; invalid?: readonly string[] }) => {
		seen.push({ trigger: context.trigger, invalid: context.invalid });
		return { success: true };
	},
};
const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations, count], actions: [probe] });

async function mount(elements: Array<Record<string, unknown>>) {
	seen.length = 0;
	const host = document.createElement('div');
	document.body.append(host);
	const events = vi.fn();
	host.addEventListener('se-action-submit-invalid', (event) => events((event as CustomEvent).detail));
	const config = engine.validateForm({
		id: 'invalid-trigger',
		steps: [{ id: 'main', title: 'Main', elements }],
		actions: [{ $type: 'probe', id: 'on-invalid', triggers: ['form_submit_invalid'] }],
	});
	createRoot(host).render(FormRenderer({ config, engine, onSubmit: vi.fn() }));
	await expect.poll(() => host.querySelector('form')).toBeTruthy();
	return { host, events };
}

test('a submit refused for an error in a field fires the form_submit_invalid entry and the DOM event once each', async () => {
	const { host, events } = await mount([
		{ $type: 'input', id: 'email', name: 'email', label: 'Email', rules: [{ $type: 'required' }] },
	]);

	host.querySelector('form')!.requestSubmit();

	await expect.poll(() => events.mock.calls.length).toBe(1);
	await expect.poll(() => seen.length).toBe(1);
	expect(seen).toEqual([{ trigger: 'form_submit_invalid', invalid: ['email'] }]);
	expect(events.mock.calls[0]?.[0].failures).toEqual([]);
});

test('a submit refused for a value its control cannot declare fires both as well, at the mismatching path', async () => {
	vi.spyOn(logger, 'error').mockImplementation(() => logger);
	const { host, events } = await mount([{ $type: 'count', id: 'count', name: 'count', label: 'Count' }]);

	await userEvent.type(host.querySelector<HTMLInputElement>('input[name="count"]')!, '3');
	host.querySelector('form')!.requestSubmit();

	await expect.poll(() => events.mock.calls.length).toBe(1);
	await expect.poll(() => seen.length).toBe(1);
	expect(seen).toEqual([{ trigger: 'form_submit_invalid', invalid: ['count'] }]);
});

test('a submit that passes fires neither', async () => {
	const { host, events } = await mount([{ $type: 'input', id: 'note', name: 'note', label: 'Note' }]);

	host.querySelector('form')!.requestSubmit();
	await new Promise((resolve) => setTimeout(resolve, 100));

	expect(events).not.toHaveBeenCalled();
	expect(seen).toEqual([]);
});
