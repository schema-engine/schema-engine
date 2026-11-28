import {
	RuiNumberField,
	RuiNumberFieldDecrementButton,
	RuiNumberFieldGroup,
	RuiNumberFieldIncrementButton,
	RuiNumberFieldInput,
	RuiNumberFieldSteppers,
} from '@ecopages/radiant-ui/number-field';
import { FieldGroup } from '../field-group.js';
import type { NumberFieldProps } from './form-number.types.js';

export function FormNumber(config: NumberFieldProps) {
	return (
		<FieldGroup config={config}>
			<RuiNumberField
				name={config.name}
				minValue={config.min}
				maxValue={config.max}
				step={config.step}
				disabled={config.disabled}
			>
				<RuiNumberFieldGroup>
					<RuiNumberFieldInput placeholder={config.placeholder} />
					<RuiNumberFieldSteppers>
						<RuiNumberFieldDecrementButton />
						<RuiNumberFieldIncrementButton />
					</RuiNumberFieldSteppers>
				</RuiNumberFieldGroup>
			</RuiNumberField>
		</FieldGroup>
	);
}
