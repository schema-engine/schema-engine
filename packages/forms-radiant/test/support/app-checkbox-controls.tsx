/**
 * The tags of an application that puts checkboxes of its own around a Radiant UI control: one inside the control, as a
 * "Show archived" switch in a list, and one beside it in the tag's markup. Neither is part of the field's value, and
 * each has the value of an option so that reading it as one shows.
 */
import { createFormEngine } from '@schema-engine/forms';
import { jsx, type JsxRenderable } from '@ecopages/jsx';
import { RuiCheckbox } from '@ecopages/radiant-ui/checkbox';
import { RuiCheckboxGroup, RuiCheckboxGroupControl } from '@ecopages/radiant-ui/checkbox-group';
import {
	RuiCombobox,
	RuiComboboxControl,
	RuiComboboxInput,
	RuiComboboxListbox,
	RuiListbox as RuiComboboxList,
} from '@ecopages/radiant-ui/combobox';
import { RuiRadio, RuiRadioGroup, RuiRadioGroupControl } from '@ecopages/radiant-ui/radio-group';
import {
	RuiListbox,
	RuiSelect,
	RuiSelectControl,
	RuiSelectListbox,
	RuiSelectTrigger,
	RuiSelectValue,
} from '@ecopages/radiant-ui/select';
import { RuiSlider } from '@ecopages/radiant-ui/slider';
import { FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { defineControlField, FormField } from '@schema-engine/forms-radiant/primitives';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
} from '@schema-engine/forms/default-elements';

/** The app's checkbox inside a control: a Radiant UI one of its own. */
const inside = () => (
	<span class="app-inside">
		<RuiCheckbox value="1">Show archived</RuiCheckbox>
	</span>
);

/** The app's checkbox beside a control: a native one. */
const beside = () => <input type="checkbox" class="app-beside" value="1" aria-label="Keep the list open" />;

const appSelect = defineControlField('app-select', {
	control: 'select',
	render: ({ value, options, selectionMode, disabled }) => (
		<div>
			{beside()}
			<RuiSelect disabled={disabled} selectionMode={selectionMode} value={value}>
				<RuiSelectControl>
					<RuiSelectTrigger disabled={disabled}>
						<RuiSelectValue />
					</RuiSelectTrigger>
				</RuiSelectControl>
				<RuiSelectListbox>
					{inside()}
					<RuiListbox embedded selectionMode={selectionMode} options={options} />
				</RuiSelectListbox>
			</RuiSelect>
		</div>
	),
});

const appCombobox = defineControlField('app-combobox', {
	control: 'combobox',
	render: ({ value, options, selectionMode, disabled, readOnly, selectedLabel }) => (
		<div>
			{beside()}
			<RuiCombobox disabled={disabled} selectionMode={selectionMode} value={value}>
				<RuiComboboxControl>
					<RuiComboboxInput disabled={disabled} readonly={readOnly} value={selectedLabel} />
				</RuiComboboxControl>
				<RuiComboboxListbox>
					{inside()}
					<RuiComboboxList embedded selectionMode={selectionMode} options={options} />
				</RuiComboboxListbox>
			</RuiCombobox>
		</div>
	),
});

const appRadio = defineControlField('app-radio', {
	control: 'radio',
	render: ({ name, value, options }) => (
		<div>
			{beside()}
			<RuiRadioGroup name={name} value={value}>
				<RuiRadioGroupControl>
					{options.map((option) => (
						<RuiRadio value={option.value} disabled={option.disabled}>
							{option.label}
						</RuiRadio>
					))}
					{inside()}
				</RuiRadioGroupControl>
			</RuiRadioGroup>
		</div>
	),
});

const appChecks = defineControlField('app-checks', {
	control: 'checkbox-group',
	render: ({ name, value, options, disabled }) => (
		<div>
			<span class="app-beside-radiant">
				<RuiCheckbox value="1">Sort by name</RuiCheckbox>
			</span>
			{beside()}
			<RuiCheckboxGroup name={name} value={value} disabled={disabled}>
				<RuiCheckboxGroupControl>
					{options.map((option) => (
						<RuiCheckbox value={option.value} checked={value.includes(option.value)}>
							{option.label}
						</RuiCheckbox>
					))}
					<input type="checkbox" class="app-inside" value="1" aria-label="Show archived" />
				</RuiCheckboxGroupControl>
			</RuiCheckboxGroup>
		</div>
	),
});

const appSlider = defineControlField('app-slider', {
	control: 'slider',
	render: ({ name, value, min, max, step, disabled, readOnly }) => (
		<div>
			{beside()}
			<RuiSlider
				name={name}
				min={min}
				max={max}
				step={step}
				disabled={disabled}
				prop:readOnly={readOnly}
				value={value}
			>
				{inside()}
			</RuiSlider>
		</div>
	),
});

export const createAppCheckboxEngine = () =>
	createFormEngine({
		elements: [
			...schemaFormRegistrations,
			{ ...SelectElementContract, render: appSelect },
			{ ...ComboboxElementContract, render: appCombobox },
			{ ...RadioElementContract, render: appRadio },
			{ ...CheckboxGroupElementContract, render: appChecks },
			{ ...SliderElementContract, render: appSlider },
		],
	});

const numbers = [
	{ value: 1, label: 'One' },
	{ value: 2, label: 'Two' },
	{ value: 3, label: 'Three' },
];

export const appCheckboxValues = { one: 2, team: 3, channel: 2, topics: [3], volume: 4, news: false };

const elements = [
	{ $type: 'select', id: 'one', name: 'one', label: 'Single', options: numbers },
	{ $type: 'combobox', id: 'team', name: 'team', label: 'Team', options: numbers },
	{ $type: 'radio', id: 'channel', name: 'channel', label: 'Channel', options: numbers },
	{
		$type: 'checkbox-group',
		id: 'topics',
		name: 'topics',
		label: 'Topics',
		options: numbers,
		rules: [{ $type: 'required', message: 'Pick a topic' }],
	},
	{ $type: 'slider', id: 'volume', name: 'volume', label: 'Volume', min: 0, max: 10, step: 1 },
];

/** A field of the application's own around a Radiant UI checkbox, with a native checkbox of its own beside it. */
const ownField = (readOnly: boolean): JsxRenderable =>
	jsx(FormField, {
		readOnly,
		children: [jsx(RuiCheckbox, { name: 'news', children: 'News' }), beside()],
	});

export function appCheckboxForm(readOnly: boolean): JsxRenderable {
	const engine = createAppCheckboxEngine();
	const config = engine.validateForm({
		id: 'app-checkboxes',
		steps: [{ id: 'main', title: 'Main', elements: elements.map((element) => ({ ...element, readOnly })) }],
	});
	return FormRenderer({ config, engine, defaultValues: appCheckboxValues, children: [ownField(readOnly)] });
}
