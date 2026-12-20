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
import { SelectElementContract, SliderElementContract } from '@schema-engine/forms/default-elements';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { defineControlField } from '@schema-engine/forms-radiant/primitives';

/** The `select` of the design system: its own markup around `rui-select`, holding the value each option declares. */
export const AcmeSelectRegistration = {
	...SelectElementContract,
	render: defineControlField('acme-select', {
		control: 'select',
		render: ({ value, options, selectionMode, placeholder, disabled, messages }) => (
			<div class="acme-select">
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
		),
	}),
};

/** The `slider` of the design system, which prints the number beside the track. */
export const AcmeSliderRegistration = {
	...SliderElementContract,
	render: defineControlField('acme-slider', {
		control: 'slider',
		render: ({ name, value, min, max, step, orientation, disabled, readOnly }) => (
			<div class="acme-slider">
				<RuiSlider
					name={name}
					min={min}
					max={max}
					step={step}
					orientation={orientation}
					disabled={disabled}
					prop:readOnly={readOnly}
					value={value}
				/>
				<output>{value[0]}</output>
			</div>
		),
	}),
};

export const engine = createFormEngine({
	elements: [...schemaFormRegistrations, AcmeSelectRegistration, AcmeSliderRegistration],
});
