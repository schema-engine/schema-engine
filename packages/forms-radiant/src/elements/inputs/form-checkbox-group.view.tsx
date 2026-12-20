import { hasSettledOptions } from '@schema-engine/forms';
import { FieldGroup } from '../field-group.js';
import type { CheckboxGroupFieldProps } from './form-checkbox-group.types.js';

/** The tag of the host the field prints and the module of `form-checkbox-group` defines. */
export const CHECKBOX_GROUP_TAG = 'se-checkbox-group';

/**
 * The field of a `checkbox-group`, around a host of `tag`.
 *
 * @remarks Every host of one takes the props of the built-in one.
 */
export function checkboxGroupField(tag: string, config: CheckboxGroupFieldProps) {
	const Host = tag as typeof CHECKBOX_GROUP_TAG;
	return (
		<FieldGroup config={config} labelFor={false}>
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

export function FormCheckboxGroup(config: CheckboxGroupFieldProps) {
	return checkboxGroupField(CHECKBOX_GROUP_TAG, config);
}
