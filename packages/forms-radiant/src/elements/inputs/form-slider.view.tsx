import { FieldGroup } from '../field-group.js';
import type { SliderFieldProps } from './form-slider.types.js';

/** The tag of the host the field prints and the module of `form-slider` defines. */
export const SLIDER_TAG = 'se-slider';

const Host = SLIDER_TAG;

export function FormSlider(config: SliderFieldProps) {
	return (
		<FieldGroup config={config}>
			<Host
				name={config.name}
				min={config.min ?? 0}
				max={config.max ?? 100}
				step={config.step ?? 1}
				orientation={config.orientation}
				disabled={config.disabled}
				readOnly={Boolean(config.readOnly)}
				value={config.defaultValue}
			/>
		</FieldGroup>
	);
}
