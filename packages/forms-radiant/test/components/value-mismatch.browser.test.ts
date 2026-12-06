import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import * as z from 'zod/mini';
import { createRoot } from '@ecopages/jsx/client';
import { RuiFieldError } from '@ecopages/radiant-ui/field';
import { RuiInput } from '@ecopages/radiant-ui/input';
import { RuiLabel } from '@ecopages/radiant-ui/label';
import { defineInput, BaseFieldSchema } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormField } from '@/elements/form-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

afterEach(() => document.body.replaceChildren());

const CountSchema = z.extend(BaseFieldSchema, { $type: z.literal('count') });

/** A control that declares a number and writes the text of a native input: the broken contract the runtime reports. */
const count = defineInput({
	$type: 'count',
	schema: CountSchema,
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

const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations, count] });
const config = engine.validateForm({
	id: 'broken',
	steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'count', id: 'count', name: 'count', label: 'Count' }] }],
});

test('a control that writes a value its declaration rejects makes its field invalid, and onSubmit is not called', async () => {
	const onSubmit = vi.fn();
	const host = document.createElement('div');
	document.body.append(host);
	const invalid = vi.fn();
	host.addEventListener('se-action-submit-invalid', (event) => invalid((event as CustomEvent).detail));
	createRoot(host).render(FormRenderer({ config, engine, onSubmit }));
	await expect.poll(() => host.querySelector('input[name="count"]')).toBeTruthy();

	const input = host.querySelector<HTMLInputElement>('input[name="count"]')!;
	await userEvent.type(input, '3');
	host.querySelector('form')!.requestSubmit();

	await expect.poll(() => invalid.mock.calls.length).toBe(1);
	expect(invalid.mock.calls[0]?.[0].failures).toEqual([]);
	await expect.poll(() => input.getAttribute('aria-invalid')).toBe('true');
	expect(onSubmit).not.toHaveBeenCalled();
});
