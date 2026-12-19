import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import de from 'react-phone-number-input/locale/de';
import { createFormEngine } from '@schema-engine/forms';
import { DateElementRegistration } from '@/components/schema-engine/forms/inputs/form-date.registration';
import { DateRangeElementRegistration } from '@/components/schema-engine/forms/inputs/form-date-range.registration';
import { PhoneInputElementRegistration } from '@/components/schema-engine/forms/inputs/form-phone-input.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { PhoneInput } from '../../../../registry/shared/primitives/phone-input';
import { PhoneInput as AriaPhoneInput } from '../../../../registry/aria/primitives/phone-input';

/** A popup needs the app's real `popover` and `button`, so the ones the Storybook project uses stand in for the stubs. */
vi.mock('@/components/ui/popover', () => import('../../.storybook/ui/popover'));
vi.mock('@/components/ui/button', () => import('../../.storybook/ui/button'));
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

const engine = createFormEngine({
	elements: [DateElementRegistration, DateRangeElementRegistration, PhoneInputElementRegistration],
});

function renderElement(element: Record<string, unknown>) {
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({ id: 'popups', steps: [{ id: 'main', title: 'Main', elements: [element] }] })}
		/>,
	);
}

describe('popover names', () => {
	test.each(['date', 'date-range'])('the %s calendar is named by the field label', async ($type) => {
		renderElement({ $type, id: 'when', name: 'when', label: 'Reisedatum' });

		await userEvent.click(screen.getByRole('button', { name: 'Reisedatum' }));

		expect(await screen.findByRole('dialog')).toHaveAccessibleName('Reisedatum');
	});

	test.each([
		['shared', PhoneInput],
		['React Aria', AriaPhoneInput],
	])("the %s country button and list take the phone library's labels", async (_, Input) => {
		render(<Input defaultCountry="DE" labels={de} />);

		const button = screen.getByRole('button', { name: `${de.country}: ${de.DE}` });
		await userEvent.click(button);

		expect(await screen.findByRole('dialog')).toHaveAccessibleName(de.country);
	});

	test.each([
		['shared', PhoneInput],
		['React Aria', AriaPhoneInput],
	])("the %s country list is named by the phone library's labels", async (_, Input) => {
		render(<Input defaultCountry="DE" labels={de} />);

		await userEvent.click(screen.getByRole('button', { name: `${de.country}: ${de.DE}` }));

		expect(await screen.findByRole('listbox')).toHaveAccessibleName(de.country);
	});

	test.each([
		['shared', PhoneInput],
		['React Aria', AriaPhoneInput],
	])('the %s country button, popover and list fall back to the field label', async (_, Input) => {
		const labels = { ...de, country: undefined } as unknown as typeof de;
		render(<Input defaultCountry="DE" labels={labels} fieldLabel="Telefon" />);

		await userEvent.click(screen.getByRole('button', { name: `Telefon: ${de.DE}` }));

		expect(await screen.findByRole('dialog')).toHaveAccessibleName('Telefon');
		expect(screen.getByRole('listbox')).toHaveAccessibleName('Telefon');
	});
});
