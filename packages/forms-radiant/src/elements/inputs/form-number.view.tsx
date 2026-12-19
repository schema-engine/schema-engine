import { FieldGroup } from '../field-group.js';
import type { NumberFieldProps } from './form-number.types.js';

/** The tag of the host the field prints and the module of `form-number` defines. */
export const NUMBER_TAG = 'se-number';

const Host = NUMBER_TAG;

export function FormNumber(config: NumberFieldProps) {
	return (
		<FieldGroup config={config}>
			<Host
				name={config.name}
				min={config.min}
				max={config.max}
				step={config.step}
				disabled={config.disabled}
				readOnly={Boolean(config.readOnly)}
				placeholder={config.placeholder}
				defaultValue={typeof config.defaultValue === 'number' ? config.defaultValue : undefined}
			/>
		</FieldGroup>
	);
}
