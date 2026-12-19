import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: [ComboboxElementRegistration, SubmitButtonElementRegistration] });

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' },
];

function renderCombobox(state: Record<string, unknown>, value: unknown = ['a']) {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'locked',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{
								$type: 'combobox',
								id: 'pick',
								name: 'pick',
								label: 'Pick',
								options,
								multiple: true,
								...state,
							},
							{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
						],
					},
				],
			})}
			defaultValues={{ pick: value }}
			onSubmit={onSubmit}
		/>,
	);
	return onSubmit;
}

describe('the Base UI combobox that takes no change', () => {
	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('%s, neither a press on its chips, its button nor the arrow keys open the list', async (_, state) => {
		renderCombobox(state);

		await userEvent.click(screen.getByText('Alpha'), { force: true });
		await userEvent.click(screen.getByRole('button', { name: 'Pick' }), { force: true });
		screen.getAllByRole('combobox')[0]?.focus();
		await userEvent.keyboard('{ArrowDown}{Enter}');

		expect(screen.queryByRole('listbox')).toBeNull();
		expect(screen.queryByRole('option')).toBeNull();
	});

	test('read-only, its chip removes nothing', async () => {
		const onSubmit = renderCombobox({ readOnly: true });

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }), { force: true });
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ pick: ['a'] });
	});

	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('%s, a single one opens no list from its input, its button or the arrow keys', async (_, state) => {
		renderCombobox({ multiple: false, ...state }, 'a');

		await userEvent.click(screen.getByRole('combobox'), { force: true });
		await userEvent.click(screen.getByRole('button', { name: 'Pick', hidden: true }), { force: true });
		screen.getByRole('combobox').focus();
		await userEvent.keyboard('{ArrowDown}{Enter}');

		expect(screen.queryByRole('listbox')).toBeNull();
	});
});
