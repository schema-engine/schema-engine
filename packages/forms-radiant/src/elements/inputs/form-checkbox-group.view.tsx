import { hasSettledOptions } from '@schema-engine/forms';
import { serializeChoiceValue } from '../../lib/choice-value.js';
import { FieldGroup } from '../field-group.js';
import type { CheckboxGroupFieldProps } from './form-checkbox-group.types.js';

/** The tag of the host the field prints and the module of `form-checkbox-group` defines. */
export const CHECKBOX_GROUP_TAG = 'se-checkbox-group';

const Host = CHECKBOX_GROUP_TAG;

export function FormCheckboxGroup(config: CheckboxGroupFieldProps) {
	return (
		<FieldGroup config={config} labelFor={false} defaultValue={serializeChoiceValue(config.defaultValue)}>
			<Host
				name={config.name}
				disabled={config.disabled}
				orientation={config.orientation}
				options={config.options}
				unsettled={!hasSettledOptions(config)}
				value={config.defaultValue}
			/>
		</FieldGroup>
	);
}
