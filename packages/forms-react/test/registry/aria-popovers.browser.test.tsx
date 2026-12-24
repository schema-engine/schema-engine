import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { page, userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import { ArrayElementContract } from '@schema-engine/forms/default-elements';
import { wizardSpec } from '@schema-engine/forms/recipes/built-in';
import { defineRecipe } from '@schema-engine/forms-react/primitives';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { StepHeader } from '../../../../registry/shared/forms/recipes/blocks/step-header';
import { StackShell } from '../../../../registry/shared/forms/recipes/shells/stack-shell';
import { StepIndicators } from '../../../../registry/aria/overlays/forms/recipes/blocks/step-indicators';
import { WizardActions } from '../../../../registry/aria/overlays/forms/recipes/blocks/wizard-actions';
import { FormArrayElements } from '../../../../registry/aria/overlays/forms/inputs/form-array-elements';
import de from 'react-phone-number-input/locale/de';
import { DatePicker } from '../../../../registry/aria/primitives/date-picker';
import { DateRangePicker } from '../../../../registry/aria/primitives/date-range-picker';
import { PhoneInput } from '../../../../registry/aria/primitives/phone-input';
import type { DateRangeValue } from '../../../../registry/shared/primitives/date-utils';

function ControlledDate({ required = true, invalid = false }: { required?: boolean; invalid?: boolean }) {
	const [value, setValue] = useState('');
	return (
		<>
			<DatePicker
				id="when"
				aria-label="Reisedatum"
				required={required}
				aria-invalid={invalid ? true : undefined}
				value={value}
				onChange={setValue}
				dateFormat="yyyy-MM-dd"
			/>
			<output data-testid="value">{value}</output>
		</>
	);
}

function ControlledRange({ required = true }: { required?: boolean }) {
	const [value, setValue] = useState<DateRangeValue>({});
	return (
		<>
			<DateRangePicker
				id="stay"
				required={required}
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
	test('the phone popup fits a page narrower than it', async () => {
		await page.viewport(300, 700);
		render(<PhoneInput defaultCountry="DE" />);

		screen.getByRole('button', { name: 'Phone number country: Germany' }).click();
		const dialog = await screen.findByRole('dialog');

		expect(dialog.offsetWidth).toBeGreaterThan(0);
		expect(dialog.offsetWidth).toBeLessThanOrEqual(276);
	});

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
	test('a label bound by `for` names the date trigger and the popover', async () => {
		render(
			<>
				<label htmlFor="when">Reisedatum</label>
				<DatePicker id="when" />
			</>,
		);

		await userEvent.click(screen.getByLabelText('Reisedatum'));

		expect(await screen.findByRole('dialog')).toHaveAccessibleName('Reisedatum');
	});

	test.each([
		['date', DatePicker],
		['date range', DateRangePicker],
	])(
		'the %s trigger and its popover keep the name of the label when the id changes again and again',
		async (_, Picker) => {
			const picker = (id: string) => (
				<>
					<label htmlFor={id}>Reisedatum</label>
					<Picker id={id} />
				</>
			);
			const view = render(picker('first'));
			for (const id of ['second', 'third']) view.rerender(picker(id));

			await userEvent.click(screen.getByLabelText('Reisedatum'));
			expect(await screen.findByRole('dialog')).toHaveAccessibleName('Reisedatum');

			for (const id of ['fourth', 'fifth']) view.rerender(picker(id));
			expect(screen.getByRole('dialog')).toHaveAccessibleName('Reisedatum');
		},
	);

	test('an invalid date trigger marks itself, since React Aria drops aria-invalid', () => {
		render(<ControlledDate invalid />);

		expect(screen.getByRole('button', { name: 'Reisedatum' })).toHaveAttribute('data-invalid');
		expect(screen.getByRole('button', { name: 'Reisedatum' })).not.toHaveAttribute('aria-invalid');
	});

	test('an optional date is cleared from its popover and a required one has no Clear', async () => {
		const view = render(<ControlledDate required={false} />);

		await userEvent.click(screen.getByRole('button', { name: 'Reisedatum' }));
		expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
		await userEvent.click(screen.getByText('15', { selector: '[role=gridcell] *' }));
		await expect.poll(() => screen.getByTestId('value').textContent).toMatch(/-15$/);

		await userEvent.click(screen.getByRole('button', { name: 'Reisedatum' }));
		await userEvent.click(await screen.findByRole('button', { name: 'Clear' }));
		await expect.poll(() => screen.getByTestId('value').textContent).toBe('');

		view.unmount();
		render(<ControlledDate />);
		await userEvent.click(screen.getByRole('button', { name: 'Reisedatum' }));
		await userEvent.click(screen.getByText('15', { selector: '[role=gridcell] *' }));
		await userEvent.click(screen.getByRole('button', { name: 'Reisedatum' }));
		expect(await screen.findByRole('dialog')).toBeVisible();
		expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
	});

	test('an optional date range is cleared from its popover', async () => {
		render(<ControlledRange required={false} />);

		await userEvent.click(screen.getByRole('button', { name: 'Aufenthalt' }));
		await userEvent.click(screen.getByText('10', { selector: '[role=gridcell] *' }));
		await userEvent.click(screen.getByText('12', { selector: '[role=gridcell] *' }));
		await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
		await expect.poll(() => screen.getByTestId('value').textContent).toContain('-10');

		await userEvent.click(screen.getByRole('button', { name: 'Aufenthalt' }));
		await userEvent.click(await screen.findByRole('button', { name: 'Clear' }));

		await expect.poll(() => screen.getByTestId('value').textContent).toBe('{}');
	});
});

const AriaArrayRegistration = defineInput({ ...ArrayElementContract, render: FormArrayElements });
const AriaWizard = defineRecipe(wizardSpec, {
	shell: StackShell,
	slots: { header: StepHeader, progress: StepIndicators, actions: WizardActions },
});
const overlayEngine = createFormEngine({
	elements: [InputElementRegistration, AriaArrayRegistration],
	recipes: [AriaWizard],
});

describe('React Aria overlays that press buttons', () => {
	test('the array elements add and remove a row through React Aria buttons', async () => {
		const form = overlayEngine.defineForm({
			id: 'rows',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{
							$type: 'arrayElements',
							id: 'tags',
							name: 'tags',
							label: 'Tags',
							addButtonText: 'Add tag',
							elements: [{ $type: 'input', id: 'tag', name: 'tag', label: 'Tag' }],
						},
					],
				},
			],
		} as Parameters<typeof overlayEngine.defineForm>[0]);
		render(<FormRenderer engine={overlayEngine} config={form} />);

		await userEvent.click(screen.getByRole('button', { name: 'Add tag' }));
		await expect.poll(() => screen.getAllByRole('textbox')).toHaveLength(1);

		await userEvent.click(screen.getByRole('button', { name: 'Remove item 1' }));
		await expect.poll(() => screen.queryAllByRole('textbox')).toHaveLength(0);
	});

	test('the wizard actions and step indicators move between steps through React Aria buttons', async () => {
		const form = overlayEngine.defineForm({
			id: 'wizard',
			view: { $type: 'wizard' },
			steps: [
				{ id: 'one', title: 'One', elements: [] },
				{ id: 'two', title: 'Two', elements: [] },
			],
		} as Parameters<typeof overlayEngine.defineForm>[0]);
		render(<FormRenderer engine={overlayEngine} config={form} />);

		expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		expect(await screen.findByText('Step 2 of 2')).toBeVisible();

		await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
		expect(await screen.findByText('Step 1 of 2')).toBeVisible();

		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await userEvent.click(screen.getByRole('button', { name: /One/ }));
		expect(await screen.findByText('Step 1 of 2')).toBeVisible();
	});
});
