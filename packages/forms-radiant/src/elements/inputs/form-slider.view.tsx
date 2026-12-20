import { FieldGroup } from '../field-group.js';
import type { SliderFieldProps } from './form-slider.types.js';

/** The tag of the host the field prints and the module of `form-slider` defines. */
export const SLIDER_TAG = 'se-slider';

/**
 * The field of a `slider`, around a host of `tag`.
 *
 * @remarks Every host of one takes the props of the built-in one.
 */
export function sliderField(tag: string, config: SliderFieldProps) {
	const Host = tag as typeof SLIDER_TAG;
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

export function FormSlider(config: SliderFieldProps) {
	return sliderField(SLIDER_TAG, config);
}
