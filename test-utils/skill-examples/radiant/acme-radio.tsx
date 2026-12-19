import { RuiRadioGroup } from '@ecopages/radiant-ui/radio-group';
import { defineControlField } from '@schema-engine/forms-radiant/primitives';
import { RadioElementContract } from '@schema-engine/forms/default-elements';

export const acmeRadioRegistration = {
	...RadioElementContract,
	render: defineControlField('acme-radio', {
		control: 'radio',
		render: ({ name, options, value }) => (
			<div class="acme-radio">
				<RuiRadioGroup name={name} options={options} value={value} />
			</div>
		),
	}),
};
