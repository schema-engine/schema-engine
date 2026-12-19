import { hasSettledOptions } from '@schema-engine/forms';
import { serializeChoiceValue } from '../../lib/choice-value.js';
import { FieldGroup } from '../field-group.js';
import type { ComboboxFieldProps } from './form-combobox.types.js';

/** The tag of the host the field prints and the module of `form-combobox` defines. */
export const COMBOBOX_TAG = 'se-combobox';

const Host = COMBOBOX_TAG;

export function FormCombobox(config: ComboboxFieldProps) {
	return (
		<FieldGroup config={config} defaultValue={serializeChoiceValue(config.defaultValue)}>
			<Host
				name={config.name}
				disabled={config.disabled}
				options={config.options}
				unsettled={!hasSettledOptions(config)}
				multiple={Boolean(config.multiple)}
				placeholder={config.placeholder}
				value={config.defaultValue}
			/>
		</FieldGroup>
	);
}
