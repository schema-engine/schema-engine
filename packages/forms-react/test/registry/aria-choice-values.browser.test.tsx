import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
} from '@schema-engine/forms/default-elements';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormRadio } from '../../../../registry/aria/overlays/forms/inputs/form-radio';
import { FormSelect } from '../../../../registry/aria/overlays/forms/inputs/form-select';
import { FormCombobox } from '../../../../registry/aria/overlays/forms/inputs/form-combobox';
import { FormCheckboxGroup } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox-group';

/**
 * The shadcn React Aria `ui` components the aria overlays bind to, as thin wrappers of `react-aria-components`.
 *
 * @remarks The config alias resolves `@/components/ui` to the shared `registry/ui-stubs`, whose props (`onValueChange`, `checked`) the aria overlays never pass, so the overlays are tested against the React Aria controls they wrap in an app.
 */
vi.mock('@/components/ui/radio-group', async () => {
	const rac = await import('react-aria-components');
	return {
		RadioGroup: rac.RadioGroup,
		RadioGroupItem: rac.Radio,
	};
});
vi.mock('@/components/ui/checkbox', async () => {
	const rac = await import('react-aria-components');
	return {
		Checkbox: rac.Checkbox,
	};
});
vi.mock('@/components/ui/select', async () => {
	const rac = await import('react-aria-components');
	return {
		Select: rac.Select,
		SelectTrigger: rac.Button,
		SelectValue: rac.SelectValue,
		SelectContent: ({ children }: { children?: ReactNode }) => (
			<rac.Popover>
				<rac.ListBox>{children}</rac.ListBox>
			</rac.Popover>
		),
		SelectItem: rac.ListBoxItem,
	};
});

const engine = createFormEngine({
	elements: [
		SubmitButtonElementRegistration,
		defineInput({ ...RadioElementContract, render: FormRadio }),
		defineInput({ ...SelectElementContract, render: FormSelect }),
		defineInput({ ...ComboboxElementContract, render: FormCombobox }),
		defineInput({ ...CheckboxGroupElementContract, render: FormCheckboxGroup }),
	],
});

const stars = [
	{ value: 1, label: 'One star' },
	{ value: 2, label: 'Two stars' },
];

/** One aria overlay driven through its React Aria control, and what the form submits afterwards. */
interface Case {
	name: string;
	element: Record<string, unknown>;
	drive: () => Promise<void>;
	submits: Record<string, unknown>;
}

const cases: Case[] = [
	{
		name: 'radio',
		element: { $type: 'radio', id: 'service', name: 'service', label: 'Service', options: stars },
		drive: async () => {
			await userEvent.click(screen.getByText('Two stars'));
			await expect.element(screen.getByRole('radio', { name: 'Two stars' })).toBeChecked();
		},
		submits: { service: 2 },
	},
	{
		name: 'checkbox-group',
		element: { $type: 'checkbox-group', id: 'extras', name: 'extras', label: 'Extras', options: stars },
		drive: async () => {
			await userEvent.click(screen.getByText('Two stars'));
			await userEvent.click(screen.getByText('One star'));
		},
		submits: { extras: [2, 1] },
	},
	{
		name: 'select',
		element: { $type: 'select', id: 'rating', name: 'rating', label: 'Rating', options: stars },
		drive: async () => {
			await userEvent.click(screen.getByRole('button', { name: 'Select an item' }));
			await userEvent.click(await screen.findByRole('option', { name: 'Two stars' }));
		},
		submits: { rating: 2 },
	},
	{
		name: 'select with multiple',
		element: { $type: 'select', id: 'ratings', name: 'ratings', label: 'Ratings', multiple: true, options: stars },
		drive: async () => {
			await userEvent.click(screen.getByText('Select options'));
			await userEvent.click(await screen.findByRole('option', { name: 'One star' }));
			await userEvent.click(await screen.findByRole('option', { name: 'Two stars' }));
			await userEvent.keyboard('{Escape}');
		},
		submits: { ratings: [1, 2] },
	},
	{
		name: 'combobox',
		element: { $type: 'combobox', id: 'flavour', name: 'flavour', label: 'Flavour', options: stars },
		drive: async () => {
			await userEvent.click(screen.getByRole('combobox', { name: 'Flavour' }));
			await userEvent.keyboard('Two');
			await userEvent.click(await screen.findByRole('option', { name: 'Two stars' }));
		},
		submits: { flavour: 2 },
	},
	{
		name: 'combobox with multiple',
		element: {
			$type: 'combobox',
			id: 'flavours',
			name: 'flavours',
			label: 'Flavours',
			multiple: true,
			options: stars,
		},
		drive: async () => {
			await userEvent.click(screen.getByRole('combobox', { name: 'Flavours' }));
			await userEvent.keyboard('One');
			await userEvent.click(await screen.findByRole('option', { name: 'One star' }));
			await userEvent.keyboard('Two');
			await userEvent.click(await screen.findByRole('option', { name: 'Two stars' }));
			await userEvent.keyboard('{Escape}');
		},
		submits: { flavours: [1, 2] },
	},
];

afterEach(() => {
	vi.restoreAllMocks();
});

describe.each(cases)('aria $name', ({ element, drive, submits }) => {
	test('submits the value the chosen option declares, a number staying a number', async () => {
		const onSubmit = vi.fn();
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const config = engine.validateForm({
			id: 'values',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [element, { $type: 'submit', id: 'send', name: 'send', label: 'Send' }],
				},
			],
		});
		render(<FormRenderer engine={engine} config={config} onSubmit={onSubmit} />);

		await drive();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length + error.mock.calls.length).toBeGreaterThan(0);
		expect(error.mock.calls).toEqual([]);
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual(submits);
	});
});
