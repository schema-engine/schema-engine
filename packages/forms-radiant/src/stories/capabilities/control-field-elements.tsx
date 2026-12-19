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
import {
	RadioElementContract,
	SelectElementContract,
	SliderElementContract,
} from '@schema-engine/forms/default-elements';
import { defineControlField } from '@/primitives.js';

/** The `select`, `radio` and `slider` of a design system, each its own markup around a Radiant UI control. */
export const controlFieldRegistrations = [
	{
		...SelectElementContract,
		render: defineControlField('story-select', {
			control: 'select',
			render: ({ value, options, selectionMode, placeholder, disabled }) => (
				<RuiSelect placeholder={placeholder} disabled={disabled} selectionMode={selectionMode} value={value}>
					<RuiSelectControl>
						<RuiSelectTrigger disabled={disabled}>
							<RuiSelectValue>
								{selectionMode === 'multiple' ? (
									<RuiEmbeddedTagGroup
										tags={options.filter((option) => value.includes(option.value))}
									/>
								) : null}
							</RuiSelectValue>
						</RuiSelectTrigger>
						<RuiSelectToggle disabled={disabled} />
					</RuiSelectControl>
					<RuiSelectListbox>
						<RuiListbox embedded selectionMode={selectionMode} options={options} />
					</RuiSelectListbox>
				</RuiSelect>
			),
		}),
	},
	{
		...RadioElementContract,
		render: defineControlField('story-radio', {
			control: 'radio',
			render: ({ name, options, value }) => <RuiRadioGroup name={name} options={options} value={value} />,
		}),
	},
	{
		...SliderElementContract,
		render: defineControlField('story-slider', {
			control: 'slider',
			render: ({ name, value, min, max, step, orientation, disabled, readOnly }) => (
				<div>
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
	},
] as const;
