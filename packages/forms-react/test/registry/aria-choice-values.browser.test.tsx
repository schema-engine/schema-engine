import { render, screen, within } from '@testing-library/react';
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
			await userEvent.click(screen.getByRole('button', { name: 'Select an item Rating' }));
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

const plans = [
	{ value: 'basic', label: 'Basic', description: 'Up to 5 users' },
	{ value: 'pro', label: 'Pro' },
];

function renderPlan(element: Record<string, unknown>) {
	const config = engine.validateForm({
		id: 'plans',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ id: 'plan', name: 'plan', label: 'Plan', options: plans, ...element }],
			},
		],
	});
	render(<FormRenderer engine={engine} config={config} />);
}

describe('the description of an aria choice option', () => {
	test.each([
		['radio', 'radio'],
		['checkbox-group', 'checkbox'],
	] as const)('%s names each option by its label and describes it by its description', ($type, role) => {
		renderPlan({ $type });

		expect(screen.getByRole(role, { name: 'Basic', description: 'Up to 5 users' })).toBeInTheDocument();
		expect(screen.getByRole(role, { name: 'Pro' })).not.toHaveAccessibleDescription();
	});

	test('select describes an option in its list and shows only the label in its trigger', async () => {
		renderPlan({ $type: 'select' });

		await userEvent.click(screen.getByRole('button', { name: 'Select an item Plan' }));
		const basic = await screen.findByRole('option', { name: 'Basic', description: 'Up to 5 users' });
		expect(screen.getByRole('option', { name: 'Pro' })).not.toHaveAccessibleDescription();
		await userEvent.click(basic);

		await expect.poll(() => screen.getByRole('button', { name: /Basic/ }).textContent).toBe('Basic');
	});

	test('select with multiple describes an option in its list', async () => {
		renderPlan({ $type: 'select', multiple: true });

		await userEvent.click(screen.getByText('Select options'));
		expect(await screen.findByRole('option', { name: 'Basic', description: 'Up to 5 users' })).toBeInTheDocument();
		expect(screen.getByRole('option', { name: 'Pro' })).not.toHaveAccessibleDescription();
	});

	test('combobox describes an option in its list and shows only the label in its input', async () => {
		renderPlan({ $type: 'combobox' });

		await userEvent.click(screen.getByRole('combobox', { name: 'Plan' }));
		await userEvent.keyboard('{ArrowDown}');
		const basic = await screen.findByRole('option', { name: 'Basic', description: 'Up to 5 users' });
		expect(screen.getByRole('option', { name: 'Pro' })).not.toHaveAccessibleDescription();
		await userEvent.click(basic);

		expect(screen.getByRole('combobox', { name: 'Plan' })).toHaveValue('Basic');
	});
});

describe('the React Aria combobox', () => {
	const combobox = { $type: 'combobox', id: 'extras', name: 'extras', label: 'Extras', options: stars };

	test.each([
		['single', false],
		['multiple', true],
	])('opens its %s list from a button React Aria names', async (_, multiple) => {
		render(
			<FormRenderer
				engine={engine}
				config={engine.validateForm({
					id: 'names',
					steps: [{ id: 'main', title: 'Main', elements: [{ ...combobox, multiple }] }],
				})}
			/>,
		);

		await userEvent.click(screen.getByRole('button', { name: /Show suggestions/ }));

		await expect.element(screen.getByRole('option', { name: 'Two stars' })).toBeVisible();
	});

	test('removes a chosen option from its chip', async () => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={engine.validateForm({
					id: 'chips',
					steps: [
						{
							id: 'main',
							title: 'Main',
							elements: [
								{ ...combobox, multiple: true },
								{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
							],
						},
					],
				})}
				defaultValues={{ extras: [1, 2] }}
				onSubmit={onSubmit}
			/>,
		);

		await userEvent.click(within(screen.getByRole('row', { name: /Two stars/ })).getByRole('button'));
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ extras: [1] });
	});
});

test('a keyboard user deselects a chosen option of an aria multiple select through its list', async () => {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'many',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{
								$type: 'select',
								id: 'pick',
								name: 'pick',
								label: 'Pick',
								options: stars,
								multiple: true,
							},
							{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
						],
					},
				],
			})}
			defaultValues={{ pick: [1, 2] }}
			onSubmit={onSubmit}
		/>,
	);

	await userEvent.tab();
	await userEvent.keyboard('{Enter}');
	await screen.findByRole('listbox');
	await userEvent.keyboard('{Home}');
	await expect.poll(() => document.activeElement).toBe(screen.getByRole('option', { name: 'One star' }));
	await userEvent.keyboard('{Enter}');
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
	await userEvent.click(screen.getByRole('button', { name: 'Send' }));

	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ pick: [2] });
});

test('an aria multiple select says which options are chosen and stays open, on the picked option, over picks', async () => {
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'chosen',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{
								$type: 'select',
								id: 'pick',
								name: 'pick',
								label: 'Pick',
								options: stars,
								multiple: true,
							},
						],
					},
				],
			})}
			defaultValues={{ pick: [2] }}
		/>,
	);
	const option = (name: string) => screen.getByRole('option', { name });

	await userEvent.tab();
	await userEvent.keyboard('{Enter}');
	const list = await screen.findByRole('listbox');

	expect(list).toHaveAttribute('aria-multiselectable', 'true');
	expect(option('One star')).toHaveAttribute('aria-selected', 'false');
	expect(option('Two stars')).toHaveAttribute('aria-selected', 'true');

	await userEvent.keyboard('{Home}');
	await expect.poll(() => document.activeElement).toBe(option('One star'));
	await userEvent.keyboard('{Enter}');

	await expect.poll(() => option('One star').getAttribute('aria-selected')).toBe('true');
	expect(screen.getByRole('listbox')).toBe(list);
	expect(option('One star')).toHaveFocus();
});
