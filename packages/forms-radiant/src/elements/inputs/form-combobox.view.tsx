import { hasSettledOptions } from '@schema-engine/forms';
import { FieldGroup } from '../field-group.js';
import type { ComboboxFieldProps } from './form-combobox.types.js';

/** The tag of the host the field prints and the module of `form-combobox` defines. */
export const COMBOBOX_TAG = 'se-combobox';

/**
 * The field of a `combobox`, around a host of `tag`.
 *
 * @remarks Every host of one takes the props of the built-in one.
 */
export function comboboxField(tag: string, config: ComboboxFieldProps) {
	const Host = tag as typeof COMBOBOX_TAG;
	return (
		<FieldGroup config={config}>
			<Host
				name={config.name}
				disabled={config.disabled}
				readOnly={Boolean(config.readOnly)}
				options={config.options}
				unsettled={!hasSettledOptions(config)}
				multiple={Boolean(config.multiple)}
				placeholder={config.placeholder}
				value={config.defaultValue}
			/>
		</FieldGroup>
	);
}

export function FormCombobox(config: ComboboxFieldProps) {
	return comboboxField(COMBOBOX_TAG, config);
}
