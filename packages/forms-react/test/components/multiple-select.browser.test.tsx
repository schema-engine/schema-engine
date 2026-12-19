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

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' },
];

function renderSelect(chosen: string[]) {
	const onSubmit = vi.fn();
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
			defaultValues={{ pick: chosen }}
			onSubmit={onSubmit}
		/>,
	);
	return onSubmit;
}

const option = (name: string) => screen.getByRole('option', { name });

test('a keyboard user deselects a chosen option of a multiple select through its list', async () => {
	const onSubmit = renderSelect(['a', 'b']);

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

test('the list says which options are chosen and stays open, on the picked option, over picks', async () => {
	renderSelect(['b']);

	await userEvent.tab();
	await userEvent.keyboard('{Enter}');
	const list = await screen.findByRole('listbox');

	expect(list).toHaveAttribute('aria-multiselectable', 'true');
	expect(option('Alpha')).toHaveAttribute('aria-selected', 'false');
	expect(option('Beta')).toHaveAttribute('aria-selected', 'true');

	await userEvent.keyboard('{Home}');
	await expect.poll(() => document.activeElement).toBe(option('Alpha'));
	await userEvent.keyboard('{Enter}');

	await expect.poll(() => option('Alpha').getAttribute('aria-selected')).toBe('true');
	expect(screen.getByRole('listbox')).toBe(list);
	expect(option('Alpha')).toHaveFocus();
});
