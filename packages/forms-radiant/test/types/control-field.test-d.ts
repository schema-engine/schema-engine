/**
 * What `defineControlField` takes and returns, for each control.
 * Run via: pnpm check-types (tsconfig.test-types.json)
 */

import { expectTypeOf } from 'vitest';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
	type ElementBinding,
	type SelectFieldConfig,
} from '@schema-engine/forms/default-elements';
import {
	defineControlField,
	type ControlFieldProps,
	type ControlOption,
} from '@schema-engine/forms-radiant/primitives';

const select = defineControlField('types-select', {
	control: 'select',
	render: (props) => {
		expectTypeOf(props).toEqualTypeOf<ControlFieldProps['select']>();
		return null;
	},
});

expectTypeOf(select).parameter(0).toEqualTypeOf<SelectFieldConfig>();

({ ...SelectElementContract, render: select }) satisfies ElementBinding<typeof SelectElementContract>;
({
	...ComboboxElementContract,
	render: defineControlField('types-combobox', { control: 'combobox', render: () => null }),
}) satisfies ElementBinding<typeof ComboboxElementContract>;
({
	...RadioElementContract,
	render: defineControlField('types-radio', { control: 'radio', render: () => null }),
}) satisfies ElementBinding<typeof RadioElementContract>;
({
	...CheckboxGroupElementContract,
	render: defineControlField('types-checks', { control: 'checkbox-group', render: () => null }),
}) satisfies ElementBinding<typeof CheckboxGroupElementContract>;
({
	...SliderElementContract,
	render: defineControlField('types-slider', { control: 'slider', render: () => null }),
}) satisfies ElementBinding<typeof SliderElementContract>;

expectTypeOf<ControlOption>().toEqualTypeOf<{
	value: string;
	label: string;
	disabled?: boolean;
	description?: string;
}>();
expectTypeOf<ControlFieldProps['slider']['value']>().toEqualTypeOf<number[]>();
expectTypeOf<ControlFieldProps['radio']['value']>().toEqualTypeOf<string>();
expectTypeOf<ControlFieldProps['combobox']['selectedLabel']>().toEqualTypeOf<string | undefined>();

// @ts-expect-error a custom element's tag has a hyphen
defineControlField('select', { control: 'select', render: () => null });
// @ts-expect-error a switch has no control field
defineControlField('types-switch', { control: 'switch', render: () => null });
// @ts-expect-error a slider takes no options
defineControlField('types-options', { control: 'slider', render: (props) => props.options });

declare const either: 'radio' | 'slider';
// @ts-expect-error one field renders one control: which of the two this takes is only known at run time
defineControlField('types-either', { control: either, render: () => null });
// @ts-expect-error a union passed as the type argument is refused too
defineControlField<'radio' | 'slider'>('types-union', { control: 'radio', render: () => null });
