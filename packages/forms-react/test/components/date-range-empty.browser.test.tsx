import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: schemaFormRegistrations });

function renderRange(defaults?: Record<string, unknown>) {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			onSubmit={onSubmit}
			defaultValues={defaults}
			config={engine.validateForm({
				id: 'trip-form',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'date-range', id: 'trip', name: 'trip', label: 'Trip' },
							{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
						],
					},
				],
			})}
		/>,
	);
	return { onSubmit };
}

const segments = (name: string) => screen.getAllByRole('textbox', { name }) as HTMLInputElement[];

describe('Date range field', () => {
	test('shows no date in From and To while nothing is selected', async () => {
		renderRange();

		await userEvent.click(screen.getByRole('button', { name: 'Trip' }));

		for (const name of ['Month', 'Day', 'Year']) {
			expect(
				segments(name).map((input) => input.value),
				`${name} of From and To`,
			).toEqual(['', '']);
		}
	});

	test('shows the dates of a selected range', async () => {
		renderRange({ trip: { from: '2026-03-10', to: '2026-03-12' } });

		await userEvent.click(screen.getByRole('button', { name: 'Trip' }));

		expect(segments('Month').map((input) => input.value)).toEqual(['3', '3']);
		expect(segments('Day').map((input) => input.value)).toEqual(['10', '12']);
		expect(segments('Year').map((input) => input.value)).toEqual(['2026', '2026']);
	});

	test('takes a date typed one segment at a time into the empty From and To, leaving each segment with the Tab that follows it', async () => {
		const { onSubmit } = renderRange();
		await userEvent.click(screen.getByRole('button', { name: 'Trip' }));

		for (const [index, date] of [
			[0, ['3', '10', '2026']],
			[1, ['3', '12', '2026']],
		] as const) {
			await userEvent.fill(segments('Month')[index]!, date[0]);
			await userEvent.tab();
			await userEvent.fill(segments('Day')[index]!, date[1]);
			await userEvent.tab();
			await userEvent.fill(segments('Year')[index]!, date[2]);
			await userEvent.tab();
			expect(segments('Month')[index]!.value, 'the month is still there').toBe(date[0]);
			expect(segments('Day')[index]!.value, 'the day is still there').toBe(date[1]);
		}
		await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ trip: { from: '2026-03-10', to: '2026-03-12' } });
	});
});
