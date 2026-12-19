import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import de from 'react-phone-number-input/locale/de';
import { DatePicker } from '../../../../registry/aria/primitives/date-picker';
import { DateRangePicker } from '../../../../registry/aria/primitives/date-range-picker';
import { PhoneInput } from '../../../../registry/aria/primitives/phone-input';
import type { DateRangeValue } from '../../../../registry/shared/primitives/date-utils';

function ControlledDate() {
	const [value, setValue] = useState('');
	return (
		<>
			<DatePicker id="when" aria-label="Reisedatum" value={value} onChange={setValue} dateFormat="yyyy-MM-dd" />
			<output data-testid="value">{value}</output>
		</>
	);
}

function ControlledRange() {
	const [value, setValue] = useState<DateRangeValue>({});
	return (
		<>
			<DateRangePicker
				id="stay"
				aria-label="Aufenthalt"
				value={value}
				onChange={setValue}
				presets={false}
				numberOfMonths={1}
			/>
			<output data-testid="value">{JSON.stringify(value)}</output>
		</>
	);
}

describe('React Aria popups', () => {
	test('the date picker opens a calendar named by its trigger and sets the picked day', async () => {
		render(<ControlledDate />);

		await userEvent.click(screen.getByRole('button', { name: 'Reisedatum' }));
		expect(await screen.findByRole('dialog')).toHaveAccessibleName('Reisedatum');

		await userEvent.click(screen.getByText('15', { selector: '[role=gridcell] *' }));

		await expect.poll(() => screen.getByTestId('value').textContent).toMatch(/^\d{4}-\d{2}-15$/);
		await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
	});

	test('the date range picker applies the range picked in its calendar', async () => {
		render(<ControlledRange />);

		await userEvent.click(screen.getByRole('button', { name: 'Aufenthalt' }));
		expect(await screen.findByRole('dialog')).toHaveAccessibleName('Aufenthalt');

		await userEvent.click(screen.getByText('10', { selector: '[role=gridcell] *' }));
		await userEvent.click(screen.getByText('12', { selector: '[role=gridcell] *' }));
		await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

		await expect
			.poll(() => JSON.parse(screen.getByTestId('value').textContent ?? '{}') as DateRangeValue)
			.toMatchObject({ from: expect.stringMatching(/-10$/), to: expect.stringMatching(/-12$/) });
	});

	test("the phone country button, dialog and list take the phone library's labels and set a country", async () => {
		const onCountryChange = vi.fn();
		render(<PhoneInput defaultCountry="DE" labels={de} onCountryChange={onCountryChange} />);

		await userEvent.click(screen.getByRole('button', { name: `${de.country}: ${de.DE}` }));
		expect(await screen.findByRole('dialog')).toHaveAccessibleName(`${de.country}: ${de.DE}`);
		expect(screen.getByRole('listbox')).toHaveAccessibleName(de.country);

		await userEvent.click(screen.getByRole('option', { name: /Italien/ }));

		await expect.poll(() => onCountryChange).toHaveBeenCalledWith('IT');
	});

	test('the phone country button and list fall back to the field label', async () => {
		const labels = { ...de, country: undefined } as unknown as typeof de;
		render(<PhoneInput defaultCountry="DE" labels={labels} fieldLabel="Telefon" />);

		await userEvent.click(screen.getByRole('button', { name: `Telefon: ${de.DE}` }));

		expect(await screen.findByRole('dialog')).toHaveAccessibleName(`Telefon: ${de.DE}`);
		expect(screen.getByRole('listbox')).toHaveAccessibleName('Telefon');
	});
});
