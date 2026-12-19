import { render } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import {
	ArrayElementContract,
	CheckboxElementContract,
	CheckboxGroupElementContract,
	ComboboxElementContract,
	InputElementContract,
	NumberElementContract,
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
	SwitchElementContract,
} from '@schema-engine/forms/default-elements';
import { describeFieldDescription } from '../../../../test-utils/field-description-acceptance';
import type { MountFocusForm } from '../../../../test-utils/field-focus-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { FormCheckbox } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox';
import { FormCheckboxGroup } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox-group';
import { FormCombobox } from '../../../../registry/aria/overlays/forms/inputs/form-combobox';
import { FormRadio } from '../../../../registry/aria/overlays/forms/inputs/form-radio';
import { FormSelect } from '../../../../registry/aria/overlays/forms/inputs/form-select';
import { FormSlider } from '../../../../registry/aria/overlays/forms/inputs/form-slider';
import { FormSwitch } from '../../../../registry/aria/overlays/forms/inputs/form-switch';
import { FormNumber } from '@/components/schema-engine/forms/inputs/form-number';
import { FormArrayElements } from '../../../../registry/aria/overlays/forms/inputs/form-array-elements';
import { FormInput } from '@/components/schema-engine/forms/inputs/form-input';

/**
 * The shadcn React Aria `ui` components the aria overlays bind to, as thin wrappers of `react-aria-components`, and the port's number field.
 *
 * @remarks The config alias resolves `@/components/ui` to the shared `registry/ui-stubs`, whose props the aria overlays never pass, and the number field to the Base UI port, so the overlays are tested against the React Aria controls they wrap in an app, as in the read-only test.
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
vi.mock('@/components/ui/slider', async () => {
	const rac = await import('react-aria-components');
	return {
		Slider: (props: React.ComponentProps<typeof rac.Slider>) => (
			<rac.Slider {...props}>
				<rac.SliderTrack>
					<rac.SliderThumb />
				</rac.SliderTrack>
			</rac.Slider>
		),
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
vi.mock(
	'@/components/ui/schema-engine/components/number-field',
	() => import('../../../../registry/aria/primitives/number-field'),
);

const engine = createFormEngine({
	elements: [
		defineInput({ ...ArrayElementContract, render: FormArrayElements }),
		defineInput({ ...InputElementContract, render: FormInput }),
		defineInput({ ...CheckboxElementContract, render: FormCheckbox }),
		defineInput({ ...CheckboxGroupElementContract, render: FormCheckboxGroup }),
		defineInput({ ...ComboboxElementContract, render: FormCombobox }),
		defineInput({ ...NumberElementContract, render: FormNumber }),
		defineInput({ ...RadioElementContract, render: FormRadio }),
		defineInput({ ...SelectElementContract, render: FormSelect }),
		defineInput({ ...SliderElementContract, render: FormSlider }),
		defineInput({ ...SwitchElementContract, render: FormSwitch }),
	],
});

const mount: MountFocusForm = async (config) => {
	const probed: Partial<FormStateContextValue> = {};
	function Probe() {
		Object.assign(probed, useFormStateContext());
		return null;
	}
	const view = render(
		<FormRenderer config={engine.validateForm(config)} engine={engine}>
			<Probe />
		</FormRenderer>,
	);
	if (!probed.container) throw new Error('The form did not mount.');
	return { container: probed.container, cleanup: view.unmount };
};

describeFieldDescription('Forms React, React Aria port', mount, {
	controlRoles: { select: 'button' },
	only: ['array', 'checkbox', 'checkbox-group', 'combobox', 'number', 'radio', 'select', 'slider', 'switch'],
	invalidByLibrary: {
		select: 'a Select marks its root data-invalid, and its trigger Button passes no aria-invalid (react-aria useButton, filterDOMProps)',
		slider: 'a Slider has no invalid state (no isInvalid on Slider; isInvalid on SliderThumb is deprecated in react-aria useSliderThumb)',
		switch: "a Switch has no invalid state (react-aria-components omits isInvalid and validate from SwitchProps, as shadcn's switch types it)",
	},
});

describe('Forms React, React Aria port: a select with an error is invalid in React Aria terms', () => {
	test('the Select around the trigger is data-invalid with an error, and not without', async () => {
		const { container, cleanup } = await mount({
			id: 'select-invalid',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{
							$type: 'select',
							id: 'fruit',
							name: 'fruit',
							label: 'Fruit',
							options: [{ value: 'apple', label: 'Apple' }],
							rules: [{ $type: 'required', message: 'Pick a fruit' }],
						},
					],
				},
			],
		});
		try {
			const select = () => document.getElementById('fruit')?.closest('.react-aria-Select');
			expect(select()).not.toBeNull();
			expect(select()?.hasAttribute('data-invalid')).toBe(false);
			await container.validate();
			await expect.poll(() => select()?.hasAttribute('data-invalid')).toBe(true);
		} finally {
			cleanup();
		}
	});
});

describe('Forms React, React Aria port: a select and a slider are labelled for React Aria', () => {
	test.each([
		[
			'select',
			{
				$type: 'select',
				id: 'fruit',
				name: 'fruit',
				label: 'Fruit',
				options: [{ value: 'apple', label: 'Apple' }],
			},
		],
		['slider', { $type: 'slider', id: 'level', name: 'level', label: 'Level', min: 0, max: 10 }],
	])('a %s given a label makes React Aria log no missing-label warning', async (_name, element) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { cleanup } = await mount({
			id: 'rac-label',
			steps: [{ id: 'main', title: 'Main', elements: [element] }],
		});
		try {
			await expect.poll(() => document.body.textContent).toContain(element.label);
			expect(warn.mock.calls.flat().filter((message) => String(message).includes('visible label'))).toEqual([]);
		} finally {
			cleanup();
			warn.mockRestore();
		}
	});
});
