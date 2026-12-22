import { render, screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { expect, test } from 'vitest';
import { PhoneInput } from '@/components/ui/schema-engine/components/phone-input';

test('the last country of the Radix phone popup can be reached on a short page', async () => {
	await page.viewport(568, 320);
	render(<PhoneInput defaultCountry="DE" />);

	screen.getByRole('button', { name: 'Phone number country: Germany' }).click();
	const list = await screen.findByRole('listbox');
	const last = within(list).getAllByRole('option').at(-1)!;

	await expect
		.poll(async () => {
			await userEvent.wheel(list, { delta: { y: 5000 } });
			const { left, top, height } = last.getBoundingClientRect();
			return last.contains(document.elementFromPoint(left + 20, top + height / 2));
		})
		.toBe(true);
	expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
});
