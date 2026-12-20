import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import type { ComponentProps, ReactNode } from 'react';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import {
	CheckboxElementContract,
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
	SwitchElementContract,
} from '@schema-engine/forms/default-elements';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { withOnChange } from '../helpers/with-on-change';
import { FormCheckbox } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox';
import { FormCheckboxGroup } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox-group';
import { FormCombobox } from '../../../../registry/aria/overlays/forms/inputs/form-combobox';
import { FormRadio } from '../../../../registry/aria/overlays/forms/inputs/form-radio';
import { FormSelect } from '../../../../registry/aria/overlays/forms/inputs/form-select';
import { FormSlider } from '../../../../registry/aria/overlays/forms/inputs/form-slider';
import { FormSwitch } from '../../../../registry/aria/overlays/forms/inputs/form-switch';
import type { ComboboxFieldProps } from '@/components/schema-engine/forms/inputs/form-combobox.types';
import type { SelectFieldProps } from '@/components/schema-engine/forms/inputs/form-select.types';
import { type Lock, lockable, LockProvider } from '../helpers/lockable';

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
vi.mock('@/components/ui/slider', async () => {
	const rac = await import('react-aria-components');
	return {
		Slider: (props: ComponentProps<typeof rac.Slider>) => (
			<rac.Slider {...props}>
				<rac.SliderTrack className="relative h-4 w-40">
					<rac.SliderThumb className="size-4" />
				</rac.SliderTrack>
			</rac.Slider>
		),
	};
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

/** The `onChange` each element is given, as an app's own code is. */
const picked = vi.fn();
const engine = createFormEngine({
	elements: [
		SubmitButtonElementRegistration,
		defineInput({ ...CheckboxElementContract, render: withOnChange(FormCheckbox, picked) }),
		defineInput({
			...CheckboxGroupElementContract,
			render: withOnChange(FormCheckboxGroup, picked),
		}),
		defineInput({ ...ComboboxElementContract, render: withOnChange(FormCombobox, picked) }),
		defineInput({ ...RadioElementContract, render: withOnChange(FormRadio, picked) }),
		defineInput({ ...SelectElementContract, render: withOnChange(FormSelect, picked) }),
		defineInput({ ...SliderElementContract, render: withOnChange(FormSlider, picked) }),
		defineInput({ ...SwitchElementContract, render: withOnChange(FormSwitch, picked) }),
	],
});

const plans = [
	{ value: 'basic', label: 'Basic' },
	{ value: 'pro', label: 'Pro' },
];

/**
 * A read-only aria overlay, the element that says it is read-only, the one that takes focus, and what a user does to change it.
 *
 * @remarks A React Aria select's trigger is a `button`, a role `aria-readonly` does not apply to, and its slider has no read-only state, so neither has a `readOnly` element.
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
		name: 'slider',
		element: { $type: 'slider', min: 0, max: 100 },
		start: 30,
		focusable: () => screen.getByRole('slider'),
		tamper: async () => {
			screen.getByRole('slider').focus();
			await userEvent.keyboard('{ArrowRight}{ArrowRight}{End}');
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
		picked.mockClear();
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
		expect(picked).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ field: start });
	});
});

const LockedSelect = lockable((props: SelectFieldProps) => <FormSelect {...props} onChange={picked} />);
const LockedCombobox = lockable((props: ComboboxFieldProps) => <FormCombobox {...props} onChange={picked} />);
const spied = createFormEngine({
	elements: [
		defineInput({ ...SelectElementContract, render: LockedSelect }),
		defineInput({ ...ComboboxElementContract, render: LockedCombobox }),
	],
});

/** A choice whose element's own `onChange` is `picked`, and a way to lock it while it is on screen. */
function renderSpied($type: 'select' | 'combobox', multiple: boolean, lock: Lock = {}) {
	picked.mockClear();
	const config = spied.validateForm({
		id: 'locks',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type, id: 'field', name: 'field', label: 'Field', options: plans, multiple }],
			},
		],
	});
	const tree = (next: Lock) => (
		<LockProvider lock={next}>
			<FormRenderer engine={spied} config={config} defaultValues={{ field: multiple ? ['basic'] : 'basic' }} />
		</LockProvider>
	);
	const { rerender } = render(tree(lock));
	return (next: Lock) => rerender(tree(next));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

const popups = [
	{ kind: 'select', multiple: false, open: '{Enter}' },
	{ kind: 'select', multiple: true, open: '{Enter}' },
	{ kind: 'combobox', multiple: false, open: '{ArrowDown}' },
	{ kind: 'combobox', multiple: true, open: '{ArrowDown}' },
] as const;

describe.each(popups)('an aria $kind, multiple: $multiple', ({ kind, multiple, open }) => {
	test.each(['disabled', 'readOnly'])(
		'closes its list and writes nothing when it turns %s while open',
		async (lock) => {
			const relock = renderSpied(kind, multiple);
			if (kind === 'select') await userEvent.tab();
			else screen.getByRole('combobox', { name: 'Field' }).focus();
			await userEvent.keyboard(open);
			await screen.findByRole('listbox');
			await userEvent.keyboard('{ArrowDown}');

			relock({ [lock]: true });

			await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
			await userEvent.keyboard('{Enter}');
			await settle();
			await userEvent.keyboard('{ArrowDown}{Enter}');
			await settle();
			expect(picked).not.toHaveBeenCalled();
		},
	);
});

test.each(['disabled', 'readOnly'])('a chip of a %s aria multiple select removes nothing and says so', (lock) => {
	renderSpied('select', true, { [lock]: true });
	const remove = screen.getByRole('button', { name: 'Remove Basic' });

	expect(remove).toHaveAttribute('aria-disabled', 'true');
	fireEvent.click(remove);
	expect(picked).not.toHaveBeenCalled();
});
