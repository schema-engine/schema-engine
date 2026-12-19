/**
 * A design system outside the repository: its own tags around Radiant UI's controls, built with public entry points only.
 *
 * @remarks
 * A tag is defined once per runtime, so the server render and the browser tests both import this one module.
 */
import { RuiAutocomplete, RuiAutocompleteCollection } from '@ecopages/radiant-ui/autocomplete';
import { RuiCheckboxGroup } from '@ecopages/radiant-ui/checkbox-group';
import {
	RuiCombobox,
	RuiComboboxControl,
	RuiComboboxInput,
	RuiComboboxListbox,
	RuiComboboxTrigger,
	RuiListbox as RuiComboboxList,
} from '@ecopages/radiant-ui/combobox';
import { RuiRadioGroup } from '@ecopages/radiant-ui/radio-group';
import {
	RuiEmbeddedTagGroup,
	RuiListbox,
	RuiSelect,
	RuiSelectControl,
	RuiSelectListbox,
	RuiSelectToggle,
	RuiSelectTrigger,
	RuiSelectValue,
} from '@ecopages/radiant-ui/select';
import { RuiSlider } from '@ecopages/radiant-ui/slider';
import { createRadiantFormEngine, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { defineControlField, type ControlFieldProps } from '@schema-engine/forms-radiant/primitives';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
} from '@schema-engine/forms/default-elements';
import type { DerivationRegistrationConstraint } from '@schema-engine/forms';
import type { JsxRenderable } from '@ecopages/jsx';

/** The props each tag's render received last, by the field's name. */
export const rendered: Partial<Record<string, ControlFieldProps[keyof ControlFieldProps]>> = {};

/** The markup each tag puts around its Radiant UI control. */
export const acmeRenders: {
	readonly [K in keyof ControlFieldProps]: (props: ControlFieldProps[K]) => JsxRenderable;
} = {
	select: (props) => {
		rendered[props.name] = props;
		const { value, options, selectionMode, placeholder, disabled, messages } = props;
		return (
			<div class="acme-select">
				<input type="checkbox" class="acme-pin" aria-label="Keep the list open" />
				<RuiSelect
					placeholder={placeholder}
					disabled={disabled}
					label={messages?.options}
					selectionMode={selectionMode}
					value={value}
				>
					<RuiSelectControl>
						<RuiSelectTrigger disabled={disabled}>
							<RuiSelectValue>
								{selectionMode === 'multiple' ? (
									<RuiEmbeddedTagGroup
										label={messages?.selectedOptions}
										removeLabel={messages?.removeOption}
										tags={value.flatMap((key) =>
											options
												.filter((option) => option.value === key)
												.map((option) => ({
													...option,
													disabled: disabled || option.disabled,
												})),
										)}
									/>
								) : null}
							</RuiSelectValue>
						</RuiSelectTrigger>
						<RuiSelectToggle disabled={disabled} aria={{ label: messages?.showOptions }} />
					</RuiSelectControl>
					<RuiSelectListbox>
						<RuiListbox embedded selectionMode={selectionMode} options={options} />
					</RuiSelectListbox>
				</RuiSelect>
			</div>
		);
	},
	combobox: (props) => {
		rendered[props.name] = props;
		const { value, options, selectionMode, placeholder, disabled, readOnly, messages, selectedLabel } = props;
		return (
			<div class="acme-combobox">
				<RuiCombobox
					placeholder={placeholder}
					disabled={disabled}
					label={messages?.suggestions}
					selectionMode={selectionMode}
					value={value}
				>
					<RuiComboboxControl>
						<RuiComboboxInput
							placeholder={placeholder}
							disabled={disabled}
							readonly={readOnly}
							value={selectedLabel}
						/>
						<RuiComboboxTrigger disabled={disabled} aria={{ label: messages?.showSuggestions }} />
					</RuiComboboxControl>
					<RuiComboboxListbox>
						<RuiAutocomplete>
							<RuiAutocompleteCollection>
								<RuiComboboxList embedded selectionMode={selectionMode} options={options} />
							</RuiAutocompleteCollection>
						</RuiAutocomplete>
					</RuiComboboxListbox>
				</RuiCombobox>
			</div>
		);
	},
	radio: (props) => {
		rendered[props.name] = props;
		return (
			<div class="acme-radio">
				<RuiRadioGroup name={props.name} options={props.options} value={props.value} />
			</div>
		);
	},
	'checkbox-group': (props) => {
		rendered[props.name] = props;
		return (
			<div class="acme-checks">
				<RuiCheckboxGroup
					name={props.name}
					orientation={props.orientation}
					disabled={props.disabled}
					options={props.options}
					value={props.value}
				/>
			</div>
		);
	},
	slider: (props) => {
		rendered[props.name] = props;
		return (
			<div class="acme-slider">
				<RuiSlider
					name={props.name}
					min={props.min}
					max={props.max}
					step={props.step}
					orientation={props.orientation}
					disabled={props.disabled}
					prop:readOnly={props.readOnly}
					value={props.value}
				/>
			</div>
		);
	},
};

export const acmeSelect = defineControlField('acme-select', { control: 'select', render: acmeRenders['select'] });

export const acmeCombobox = defineControlField('acme-combobox', {
	control: 'combobox',
	render: acmeRenders['combobox'],
});

export const acmeRadio = defineControlField('acme-radio', { control: 'radio', render: acmeRenders['radio'] });

export const acmeChecks = defineControlField('acme-checks', {
	control: 'checkbox-group',
	render: acmeRenders['checkbox-group'],
});

export const acmeSlider = defineControlField('acme-slider', { control: 'slider', render: acmeRenders['slider'] });

export const acmeRegistrations = [
	{ ...SelectElementContract, render: acmeSelect },
	{ ...ComboboxElementContract, render: acmeCombobox },
	{ ...RadioElementContract, render: acmeRadio },
	{ ...CheckboxGroupElementContract, render: acmeChecks },
	{ ...SliderElementContract, render: acmeSlider },
] as const;

/** An engine whose five choice and range elements are the design system's own: the last registration of a `$type` wins. */
export const createAcmeEngine = (derivations: readonly DerivationRegistrationConstraint[] = []) =>
	createRadiantFormEngine({ elements: [...schemaFormRegistrations, ...acmeRegistrations], derivations });

const numbers = [
	{ value: 1, label: 'One' },
	{ value: 2, label: 'Two' },
	{ value: 3, label: 'Three' },
];

/** One field of each control, each holding numbers. */
export const acmeElements = [
	{ $type: 'select', id: 'one', name: 'one', label: 'Single', options: numbers },
	{ $type: 'select', id: 'many', name: 'many', label: 'Many', options: numbers, multiple: true },
	{ $type: 'combobox', id: 'team', name: 'team', label: 'Team', options: numbers },
	{ $type: 'radio', id: 'channel', name: 'channel', label: 'Channel', options: numbers },
	{ $type: 'checkbox-group', id: 'topics', name: 'topics', label: 'Topics', options: numbers },
	{ $type: 'slider', id: 'volume', name: 'volume', label: 'Volume', min: 0, max: 10, step: 1 },
] as const;
