import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

/** A select's list is a portal, so the real Base UI select the Storybook project uses stands in for the stub. */
vi.mock('@/components/ui/select', () => import('../../.storybook/ui/select'));

const engine = createFormEngine({ elements: [SelectElementRegistration, SubmitButtonElementRegistration] });

test('a keyboard user deselects a chosen option of a multiple select through its list', async () => {
	const onSubmit = vi.fn();
	const options = [
		{ value: 'a', label: 'Alpha' },
		{ value: 'b', label: 'Beta' },
	];
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'many',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'select', id: 'pick', name: 'pick', label: 'Pick', options, multiple: true },
							{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
						],
					},
				],
			})}
			defaultValues={{ pick: ['a', 'b'] }}
			onSubmit={onSubmit}
		/>,
	);

	await userEvent.tab();
	expect(screen.getByRole('combobox')).toHaveFocus();
	await userEvent.keyboard('{Enter}');
	await screen.findByRole('listbox');
	await userEvent.keyboard('{Home}');
	await expect.poll(() => document.activeElement).toBe(screen.getByRole('option', { name: 'Alpha' }));
	await userEvent.keyboard('{Enter}');
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
	await userEvent.click(screen.getByRole('button', { name: 'Send' }));

	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ pick: ['b'] });
});
