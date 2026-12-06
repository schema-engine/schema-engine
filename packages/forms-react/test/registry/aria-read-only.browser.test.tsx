import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import {
	CheckboxElementContract,
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
	SwitchElementContract,
} from '@schema-engine/forms/default-elements';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormCheckbox } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox';
import { FormCheckboxGroup } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox-group';
import { FormCombobox } from '../../../../registry/aria/overlays/forms/inputs/form-combobox';
import { FormRadio } from '../../../../registry/aria/overlays/forms/inputs/form-radio';
import { FormSelect } from '../../../../registry/aria/overlays/forms/inputs/form-select';
import { FormSwitch } from '../../../../registry/aria/overlays/forms/inputs/form-switch';

/**
 * The shadcn React Aria `ui` components the aria overlays bind to, as thin wrappers of `react-aria-components`.
 *
 * @remarks The config alias resolves `@/components/ui` to the shared `registry/ui-stubs`, whose props the aria overlays never pass, so the overlays are tested against the React Aria controls they wrap in an app.
 */
vi.mock('@/components/ui/radio-group', async () => {
	const rac = await import('react-aria-components');
	return { RadioGroup: rac.RadioGroup, RadioGroupItem: rac.Radio };
});
vi.mock('@/components/ui/checkbox', async () => {
	const rac = await import('react-aria-components');
	return { Checkbox: rac.Checkbox };
});
vi.mock('@/components/ui/switch', async () => {
	const rac = await import('react-aria-components');
	return { Switch: rac.Switch };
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
		defineInput({ ...CheckboxElementContract, render: FormCheckbox }),
		defineInput({ ...CheckboxGroupElementContract, render: FormCheckboxGroup }),
		defineInput({ ...ComboboxElementContract, render: FormCombobox }),
		defineInput({ ...RadioElementContract, render: FormRadio }),
		defineInput({ ...SelectElementContract, render: FormSelect }),
		defineInput({ ...SwitchElementContract, render: FormSwitch }),
	],
});

const plans = [
	{ value: 'basic', label: 'Basic' },
	{ value: 'pro', label: 'Pro' },
];

/**
 * A read-only aria overlay, the element that says it is read-only, the one that takes focus, and what a user does to change it.
 *
 * @remarks A React Aria select's trigger is a `button`, a role `aria-readonly` does not apply to, so the select has no `readOnly` element.
 */
interface Case {
	name: string;
	element: Record<string, unknown>;
	start: unknown;
	readOnly?: () => HTMLElement;
	focusable: () => HTMLElement;
	tamper: () => Promise<void>;
}

const cases: Case[] = [
	{
		name: 'radio',
		element: { $type: 'radio', options: plans },
		start: 'basic',
		readOnly: () => screen.getByRole('radiogroup'),
		focusable: () => screen.getByRole('radio', { name: 'Basic' }),
		tamper: async () => {
			await userEvent.click(screen.getByText('Pro'));
			screen.getByRole('radio', { name: 'Basic' }).focus();
			await userEvent.keyboard('{ArrowDown}');
		},
	},
	{
		name: 'checkbox',
		element: { $type: 'checkbox' },
		start: true,
		readOnly: () => screen.getByRole('checkbox', { name: 'Field' }),
		focusable: () => screen.getByRole('checkbox', { name: 'Field' }),
		tamper: async () => {
			screen.getByRole('checkbox', { name: 'Field' }).focus();
			await userEvent.keyboard(' ');
		},
	},
	{
		name: 'switch',
		element: { $type: 'switch' },
		start: true,
		readOnly: () => screen.getByRole('switch'),
		focusable: () => screen.getByRole('switch'),
		tamper: async () => {
			await userEvent.click(screen.getByText('Field'));
		},
	},
	{
		name: 'checkbox-group',
		element: { $type: 'checkbox-group', options: plans },
		start: ['basic'],
		readOnly: () => screen.getByRole('checkbox', { name: 'Pro' }),
		focusable: () => screen.getByRole('checkbox', { name: 'Pro' }),
		tamper: async () => {
			await userEvent.click(screen.getByText('Pro'));
			await userEvent.click(screen.getByText('Basic'));
		},
	},
	{
		name: 'combobox',
		element: { $type: 'combobox', options: plans },
		start: 'basic',
		readOnly: () => screen.getByRole('combobox', { name: 'Field' }),
		focusable: () => screen.getByRole('combobox', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('combobox', { name: 'Field' }));
			await userEvent.keyboard('{End}{Backspace>5/}Pro{ArrowDown}');
		},
	},
	{
		name: 'select',
		element: { $type: 'select', options: plans },
		start: 'basic',
		focusable: () => screen.getByRole('button', { name: /Basic/ }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('button', { name: /Basic/ }));
			await userEvent.click(await screen.findByRole('option', { name: 'Pro' }));
		},
	},
];

/** Whether assistive technology hears the element is read-only: `aria-readonly`, or the native `readOnly` of a text input it maps from. */
function isReadOnly(element: HTMLElement): boolean {
	return (
		element.getAttribute('aria-readonly') === 'true' || (element instanceof HTMLInputElement && element.readOnly)
	);
}

describe.each(cases)('a read-only aria $name', ({ element, start, readOnly, focusable, tamper }) => {
	test('keeps its value when the user tries to change it, stays focusable and submits the value', async () => {
		const onSubmit = vi.fn();
		const config = engine.validateForm({
			id: 'read-only',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ id: 'field', name: 'field', label: 'Field', readOnly: true, ...element },
						{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
					],
				},
			],
		});
		render(<FormRenderer engine={engine} config={config} defaultValues={{ field: start }} onSubmit={onSubmit} />);

		if (readOnly) expect(isReadOnly(readOnly())).toBe(true);
		focusable().focus();
		expect(focusable()).toHaveFocus();

		await tamper();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ field: start });
	});
});
