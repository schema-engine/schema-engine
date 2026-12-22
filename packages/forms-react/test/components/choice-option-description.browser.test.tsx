import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: schemaFormRegistrations });

const plans = [
	{ value: 'basic', label: 'Basic', description: 'Up to 5 users' },
	{ value: 'pro', label: 'Pro' },
];

function renderElement(element: Record<string, unknown>) {
	const config = engine.validateForm({
		id: 'plans',
		steps: [{ id: 'main', title: 'Main', elements: [{ name: 'plan', label: 'Plan', options: plans, ...element }] }],
	});
	render(<FormRenderer engine={engine} config={config} />);
}

describe('the description of a choice option', () => {
	test.each([
		['radio', 'radio'],
		['checkbox-group', 'checkbox'],
	] as const)('%s names each option by its label and describes it by its description', ($type, role) => {
		renderElement({ $type, id: 'plan' });

		expect(screen.getByRole(role, { name: 'Basic', description: 'Up to 5 users' })).toBeInTheDocument();
		expect(screen.getByRole(role, { name: 'Pro' })).not.toHaveAccessibleDescription();
	});

	test('select describes an option in its list and shows only the label in its trigger', async () => {
		renderElement({ $type: 'select', id: 'plan' });

		const trigger = screen.getByRole('combobox', { name: 'Plan' });
		await userEvent.click(trigger);
		const basic = await screen.findByRole('option', { name: 'Basic', description: 'Up to 5 users' });
		expect(screen.getByRole('option', { name: 'Pro' })).not.toHaveAccessibleDescription();
		await userEvent.click(basic);

		await expect.poll(() => trigger.querySelector('[data-slot="select-value"]')?.textContent).toBe('Basic');
	});

	test('select with multiple describes an option in its list', async () => {
		renderElement({ $type: 'select', id: 'plan', multiple: true });

		await userEvent.click(screen.getByRole('combobox', { name: 'Plan' }));
		expect(await screen.findByRole('option', { name: 'Basic', description: 'Up to 5 users' })).toBeInTheDocument();
		expect(screen.getByRole('option', { name: 'Pro' })).not.toHaveAccessibleDescription();
	});

	test('combobox describes an option in its list and shows only the label in its input', async () => {
		renderElement({ $type: 'combobox', id: 'plan' });

		await userEvent.click(screen.getByRole('combobox', { name: 'Plan' }));
		const basic = await screen.findByRole('option', { name: 'Basic', description: 'Up to 5 users' });
		expect(screen.getByRole('option', { name: 'Pro' })).not.toHaveAccessibleDescription();
		await userEvent.click(basic);

		expect(screen.getByRole('combobox', { name: 'Plan' })).toHaveValue('Basic');
	});
});
