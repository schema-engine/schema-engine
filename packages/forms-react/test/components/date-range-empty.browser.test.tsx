import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';

const engine = createFormEngine({ elements: schemaFormRegistrations });

function renderRange(defaults?: Record<string, unknown>) {
	render(
		<FormRenderer
			engine={engine}
			defaultValues={defaults}
			config={engine.validateForm({
				id: 'trip-form',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [{ $type: 'date-range', id: 'trip', name: 'trip', label: 'Trip' }],
					},
				],
			})}
		/>,
	);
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
});
