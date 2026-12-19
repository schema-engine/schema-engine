import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';

/** The app's real popover and button, as in a shadcn install, so focus moves as it does there. */
vi.mock('@/components/ui/popover', () => import('../../.storybook/ui/popover'));
vi.mock('@/components/ui/button', () => import('../../.storybook/ui/button'));

const engine = createFormEngine({ elements: schemaFormRegistrations });

const now = new Date();
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

const day = (number: string) =>
	Array.from(document.querySelectorAll<HTMLButtonElement>('[role="grid"] button')).find(
		(button) => button.textContent === number && !button.disabled,
	)!;

function renderField(element: Record<string, unknown>) {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			onSubmit={onSubmit}
			config={engine.validateForm({
				id: 'pick',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [element, { $type: 'submit', id: 'send', name: 'send', label: 'Send' }],
					},
				],
			})}
		/>,
	);
	return onSubmit;
}

/**
 * Guards the calendar an app installs, shadcn's, against the lost click that its inline `components` once caused.
 *
 * @remarks
 * Pressing a day moves focus out of the control the user was in, so the form renders between the press and the
 * release. A calendar whose parts are new component types on every render remounts its day grid then, and the release
 * lands on a grid that is gone, so no click happens. The unit of the test is a real mouse press after focus was in the field.
 */
describe('Picking a day with the mouse', () => {
	test('picks a day of the date calendar after the focus was in the field', async () => {
		const onSubmit = renderField({
			$type: 'date',
			id: 'start',
			name: 'start',
			label: 'Start',
			rules: [{ $type: 'required', message: 'Required' }],
		});
		const trigger = screen.getByRole('button', { name: /Start/ });
		await userEvent.click(trigger);
		trigger.focus();

		await userEvent.click(day('15'));
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ start: `${month}-15` });
	});

	test('picks the days of the date range calendar after the focus was in a segment', async () => {
		const onSubmit = renderField({
			$type: 'date-range',
			id: 'trip',
			name: 'trip',
			label: 'Trip',
			rules: [{ $type: 'required', message: 'Required' }],
		});
		await userEvent.click(screen.getByRole('button', { name: /Trip/ }));
		await userEvent.click(screen.getAllByRole('textbox', { name: 'Month' })[0]!);

		await userEvent.click(day('10'));
		await userEvent.click(day('12'));
		await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ trip: { from: `${month}-10`, to: `${month}-12` } });
	});
});
