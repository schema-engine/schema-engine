import { FieldGroup } from '../field-group.js';
import type { RadioFieldProps } from './form-radio.types.js';

/** The tag of the host the field prints and the module of `form-radio` defines. */
export const RADIO_GROUP_TAG = 'se-radio-group';

const Host = RADIO_GROUP_TAG;

export function FormRadio(config: RadioFieldProps) {
	return (
		<FieldGroup config={config} labelFor={false}>
			<Host name={config.name} disabled={config.disabled} options={config.options} value={config.defaultValue} />
		</FieldGroup>
	);
}
