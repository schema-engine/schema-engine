import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { DatePicker } from '../../../../registry/shared/primitives/date-picker';
import { DateRangePicker } from '../../../../registry/shared/primitives/date-range-picker';
import { PhoneInput } from '../../../../registry/shared/primitives/phone-input';

describe('the popovers of a Radix install', () => {
	test.each([
		['date picker', <DatePicker aria-label="When" />, 'When'],
		['date range picker', <DateRangePicker aria-label="When" />, 'When'],
		['phone input', <PhoneInput defaultCountry="DE" />, 'Phone number country: Germany'],
	])('the button of the %s shows its content and opens the dialog it points at', async (_, element, name) => {
		render(element);
		const button = screen.getByRole('button', { name });

		expect(button).not.toBeEmptyDOMElement();
		await userEvent.click(button);
		const dialog = await screen.findByRole('dialog');

		expect(button).toHaveAttribute('aria-expanded', 'true');
		expect(button.getAttribute('aria-controls')).toBe(dialog.id);
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
		expect(button).toHaveFocus();
	});
});
