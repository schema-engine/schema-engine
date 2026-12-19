import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { DatePicker } from '../../../../registry/shared/primitives/date-picker';
import { DateRangePicker } from '../../../../registry/shared/primitives/date-range-picker';
import { PhoneInput } from '../../../../registry/shared/primitives/phone-input';

/**
 * A Radix install gets shadcn's Radix `popover` and `button` and the port's own popover button.
 *
 * @remarks The other tests resolve these to Base UI shaped parts, whose triggers take `render`, which Radix's do not.
 */
vi.mock('@/components/ui/popover', () => import('../../../../registry/radix/ui-stubs/popover'));
vi.mock('@/components/ui/button', () => import('../../../../registry/radix/ui-stubs/button'));
vi.mock(
	'@/components/ui/schema-engine/components/popover-button',
	async () => await import('../../../../registry/radix/primitives/popover-button'),
);
vi.mock('@/components/ui/command', async () => {
	const { Command } = await import('cmdk');
	return {
		Command,
		CommandInput: Command.Input,
		CommandList: Command.List,
		CommandEmpty: Command.Empty,
		CommandGroup: Command.Group,
		CommandItem: Command.Item,
	};
});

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
