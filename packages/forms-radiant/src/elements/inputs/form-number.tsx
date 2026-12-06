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

/**
 * @remarks
 * The default is the input's own `value` attribute, not only the field's seeded default: the attribute is the
 * input's step base when there is no `min`, so without it a default off the step grid (1.5 with step 1) is a
 * native `stepMismatch` that blocks submitting the untouched field, on the server and after hydration alike.
 */
export function FormNumber(config: NumberFieldProps) {
	return (
		<FieldGroup config={config}>
			<RuiNumberField
				name={config.name}
				minValue={config.min}
				maxValue={config.max}
				step={config.step}
				disabled={config.disabled}
				prop:readOnly={Boolean(config.readOnly)}
			>
				<RuiNumberFieldGroup>
					<RuiNumberFieldInput
						placeholder={config.placeholder}
						value={typeof config.defaultValue === 'number' ? config.defaultValue : undefined}
					/>
					<RuiNumberFieldSteppers>
						<RuiNumberFieldDecrementButton />
						<RuiNumberFieldIncrementButton />
					</RuiNumberFieldSteppers>
				</RuiNumberFieldGroup>
			</RuiNumberField>
		</FieldGroup>
	);
}
