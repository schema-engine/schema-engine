import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormContext } from '@/hooks';

const engine = createFormEngine({ elements: schemaFormRegistrations });

const plans = [
	{ value: 'basic', label: 'Basic' },
	{ value: 'pro', label: 'Pro' },
];

/** A read-only element of the shared registry, the element `aria-readonly` lands on, the one that takes focus when it is not that one, and what a user does to change it. */
interface Case {
	name: string;
	element: Record<string, unknown>;
	start: unknown;
	control: () => HTMLElement;
	focusable?: () => HTMLElement;
	tamper: () => Promise<void>;
}

const cases: Case[] = [
	{
		name: 'select',
		element: { $type: 'select', options: plans },
		start: 'basic',
		control: () => screen.getByRole('button', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('option', { name: 'Pro' }));
		},
	},
	{
		name: 'select with multiple',
		element: { $type: 'select', multiple: true, options: plans },
		start: ['basic'],
		control: () => screen.getByRole('button', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('option', { name: 'Pro' }));
			await userEvent.click(screen.getByRole('button', { name: 'Remove Basic' }));
		},
	},
	{
		name: 'radio',
		element: { $type: 'radio', options: plans },
		start: 'basic',
		control: () => screen.getByRole('radiogroup'),
		focusable: () => screen.getByRole('radio', { name: 'Basic' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('radio', { name: 'Pro' }));
		},
	},
	{
		name: 'checkbox',
		element: { $type: 'checkbox' },
		start: true,
		control: () => screen.getByRole('checkbox', { name: 'Field' }),
		tamper: async () => {
			screen.getByRole('checkbox', { name: 'Field' }).focus();
			await userEvent.keyboard(' ');
		},
	},
	{
		name: 'switch',
		element: { $type: 'switch' },
		start: true,
		control: () => screen.getByRole('switch', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('switch', { name: 'Field' }));
		},
	},
	{
		name: 'slider',
		element: { $type: 'slider', min: 0, max: 100 },
		start: 30,
		control: () => screen.getByRole('slider'),
		tamper: async () => {
			screen.getByRole('slider').focus();
			await userEvent.keyboard('{ArrowRight}{ArrowRight}{End}');
		},
	},
	{
		name: 'checkbox-group',
		element: { $type: 'checkbox-group', options: plans },
		start: ['basic'],
		control: () => screen.getByRole('checkbox', { name: 'Pro' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('checkbox', { name: 'Pro' }));
			await userEvent.click(screen.getByRole('checkbox', { name: 'Basic' }));
		},
	},
];

describe.each(cases)('a read-only $name', ({ element, start, control, focusable = control, tamper }) => {
	test('keeps its value when the user tries to change it, says so, stays focusable and submits the value', async () => {
		const onSubmit = vi.fn();
		const config = engine.validateForm({
			id: 'read-only',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ id: 'field', name: 'field', label: 'Field', readOnly: true, ...element },
						{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
					],
				},
			],
		});
		render(<FormRenderer engine={engine} config={config} defaultValues={{ field: start }} onSubmit={onSubmit} />);

		expect(control()).toHaveAttribute('aria-readonly', 'true');
		expect(focusable()).toBeEnabled();
		focusable().focus();
		expect(focusable()).toHaveFocus();

		await tamper();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ field: start });
	});
});

function SetAgree() {
	const { setValue } = useFormContext();
	return (
		<button type="button" onClick={() => setValue('agree', true)}>
			Agree from code
		</button>
	);
}

test('a read-only field still takes a value from code', async () => {
	const config = engine.validateForm({
		id: 'read-only',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'checkbox', id: 'agree', name: 'agree', label: 'Agree', readOnly: true }],
			},
		],
	});
	render(
		<FormRenderer engine={engine} config={config}>
			<SetAgree />
		</FormRenderer>,
	);

	await userEvent.click(screen.getByRole('button', { name: 'Agree from code' }));

	await expect.element(screen.getByRole('checkbox', { name: 'Agree' })).toBeChecked();
});
