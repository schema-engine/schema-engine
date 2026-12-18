import '@ecopages/radiant-ui/checkbox-group';
import { RuiCheckbox } from '@ecopages/radiant-ui/checkbox';
import { FieldGroup, RequiredMarker, fieldRequired } from '../field-group.js';
import type { CheckboxFieldProps } from './form-checkbox.types.js';

export function FormCheckbox(config: CheckboxFieldProps) {
	return (
		<FieldGroup config={config} labelPlacement="none">
			<RuiCheckbox
				id={config.id}
				name={config.name}
				checked={config.defaultValue === true}
				indeterminate={config.indeterminate}
				disabled={config.disabled}
			>
				<span class={config.label ? undefined : 'se-visually-hidden'}>{config.label || config.name}</span>
				<RequiredMarker required={fieldRequired(config)} />
			</RuiCheckbox>
		</FieldGroup>
	);
}
