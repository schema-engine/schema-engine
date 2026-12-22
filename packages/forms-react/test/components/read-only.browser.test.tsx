import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import {
	CheckboxElementContract,
	CheckboxGroupElementContract,
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
	SwitchElementContract,
} from '@schema-engine/forms/default-elements';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormCheckbox } from '@/components/schema-engine/forms/inputs/form-checkbox';
import { FormCheckboxGroup } from '@/components/schema-engine/forms/inputs/form-checkbox-group';
import { FormRadio } from '@/components/schema-engine/forms/inputs/form-radio';
import { FormSelect } from '@/components/schema-engine/forms/inputs/form-select';
import { FormSlider } from '@/components/schema-engine/forms/inputs/form-slider';
import { FormSwitch } from '@/components/schema-engine/forms/inputs/form-switch';
import { FormRenderer } from '@/components/internals/form-renderer';
import { withOnChange } from '../helpers/with-on-change';
import { useFormContext } from '@/hooks';

const engine = createFormEngine({ elements: schemaFormRegistrations });

/** The `onChange` each element of `spied` is given, as an app's own code is. */
const picked = vi.fn();
const ObservedCheckbox = defineInput({ ...CheckboxElementContract, render: withOnChange(FormCheckbox, picked) });
const ObservedCheckboxGroup = defineInput({
	...CheckboxGroupElementContract,
	render: withOnChange(FormCheckboxGroup, picked),
});
const ObservedRadio = defineInput({ ...RadioElementContract, render: withOnChange(FormRadio, picked) });
const ObservedSelect = defineInput({ ...SelectElementContract, render: withOnChange(FormSelect, picked) });
const ObservedSlider = defineInput({ ...SliderElementContract, render: withOnChange(FormSlider, picked) });
const ObservedSwitch = defineInput({ ...SwitchElementContract, render: withOnChange(FormSwitch, picked) });
const spied = createFormEngine({
	elements: [
		SubmitButtonElementRegistration,
		ObservedCheckbox,
		ObservedCheckboxGroup,
		ObservedRadio,
		ObservedSelect,
		ObservedSlider,
		ObservedSwitch,
	],
});

const plans = [
	{ value: 'basic', label: 'Basic' },
	{ value: 'pro', label: 'Pro' },
];

/** A read-only element of the shared registry, the element `aria-readonly` lands on, the one that takes focus when it is not that one, and what a user does to change it. */
interface Case {
	name: string;
	element: Record<string, unknown>;
	start: unknown;
	control: () => HTMLElement;
	focusable?: () => HTMLElement;
	/** The element that says the field is read-only, where the control's library says it elsewhere. */
	saysIt?: () => HTMLElement;
	tamper: () => Promise<void>;
}

const cases: Case[] = [
	{
		name: 'select',
		element: { $type: 'select', options: plans },
		start: 'basic',
		control: () => screen.getByRole('combobox', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('combobox', { name: 'Field' }));
			await userEvent.click(await screen.findByRole('option', { name: 'Pro' }));
		},
	},
	{
		name: 'select with multiple',
		element: { $type: 'select', multiple: true, options: plans },
		start: ['basic'],
		control: () => screen.getByRole('combobox', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('combobox', { name: 'Field' }));
			await userEvent.click(await screen.findByRole('option', { name: 'Pro' }));
			await userEvent.keyboard('{Escape}');
			await userEvent.click(await screen.findByRole('button', { name: 'Remove Basic' }), { force: true });
		},
	},
	{
		name: 'radio',
		element: { $type: 'radio', options: plans },
		start: 'basic',
		control: () => screen.getByRole('radiogroup'),
		focusable: () => screen.getByRole('radio', { name: 'Basic' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('radio', { name: 'Pro' }));
		},
	},
	{
		name: 'checkbox',
		element: { $type: 'checkbox' },
		start: true,
		control: () => screen.getByRole('checkbox', { name: 'Field' }),
		tamper: async () => {
			screen.getByRole('checkbox', { name: 'Field' }).focus();
			await userEvent.keyboard(' ');
		},
	},
	{
		name: 'switch',
		element: { $type: 'switch' },
		start: true,
		control: () => screen.getByRole('switch', { name: 'Field' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('switch', { name: 'Field' }));
		},
	},
	{
		name: 'slider',
		element: { $type: 'slider', min: 0, max: 100 },
		start: 30,
		control: () => screen.getByRole('slider'),
		/* Base UI puts no `aria-readonly` on a thumb, so the slider's group says it. */
		saysIt: () => screen.getByRole('group', { name: 'Field' }),
		tamper: async () => {
			screen.getByRole('slider').focus();
			await userEvent.keyboard('{ArrowRight}{ArrowRight}{End}');
		},
	},
	{
		name: 'checkbox-group',
		element: { $type: 'checkbox-group', options: plans },
		start: ['basic'],
		control: () => screen.getByRole('checkbox', { name: 'Pro' }),
		tamper: async () => {
			await userEvent.click(screen.getByRole('checkbox', { name: 'Pro' }));
			await userEvent.click(screen.getByRole('checkbox', { name: 'Basic' }));
		},
	},
];

describe.each(cases)(
	'a read-only $name',
	({ element, start, control, focusable = control, saysIt = control, tamper }) => {
		test('keeps its value when the user tries to change it, says so, stays focusable and submits the value', async () => {
			picked.mockClear();
			const onSubmit = vi.fn();
			const config = spied.validateForm({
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
			render(
				<FormRenderer engine={spied} config={config} defaultValues={{ field: start }} onSubmit={onSubmit} />,
			);

			/* A Base UI slider shows its thumb once it has measured its track. */
			await expect.poll(control).toBeVisible();
			expect(saysIt()).toHaveAttribute('aria-readonly', 'true');
			expect(focusable()).toBeEnabled();
			focusable().focus();
			expect(focusable()).toHaveFocus();

			await tamper();
			expect(picked).not.toHaveBeenCalled();
			await userEvent.click(screen.getByRole('button', { name: 'Send' }));

			await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
			expect(onSubmit.mock.calls[0]?.[0]).toEqual({ field: start });
		});
	},
);

function SetAgree() {
	const { setValue } = useFormContext();
	return (
		<button type="button" onClick={() => setValue('agree', true)}>
			Agree from code
		</button>
	);
}

test('a read-only field still takes a value from code', async () => {
	const config = engine.validateForm({
		id: 'read-only',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'checkbox', id: 'agree', name: 'agree', label: 'Agree', readOnly: true }],
			},
		],
	});
	render(
		<FormRenderer engine={engine} config={config}>
			<SetAgree />
		</FormRenderer>,
	);

	await userEvent.click(screen.getByRole('button', { name: 'Agree from code' }));

	await expect.element(screen.getByRole('checkbox', { name: 'Agree' })).toBeChecked();
});
