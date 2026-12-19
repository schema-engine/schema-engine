import { FieldGroup } from '../field-group.js';
import type { RadioFieldProps } from './form-radio.types.js';

/** The tag of the host the field prints and the module of `form-radio` defines. */
export const RADIO_GROUP_TAG = 'se-radio-group';

/**
 * The field of a `radio`, around a host of `tag`.
 *
 * @remarks Every host of one takes the props of the built-in one.
 */
export function radioField(tag: string, config: RadioFieldProps) {
	const Host = tag as typeof RADIO_GROUP_TAG;
	return (
		<FieldGroup config={config} labelFor={false}>
			<Host name={config.name} disabled={config.disabled} options={config.options} value={config.defaultValue} />
		</FieldGroup>
	);
}

export function FormRadio(config: RadioFieldProps) {
	return radioField(RADIO_GROUP_TAG, config);
}
