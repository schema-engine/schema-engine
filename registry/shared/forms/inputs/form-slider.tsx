import { useState } from 'react';
import { Slider } from '@/components/ui/schema-engine/components/slider';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import type { SliderFieldProps } from './form-slider.types';

/**
 * @remarks
 * The form focuses the thumb at once when it can. A thumb its library still hides, as in the commit that shows the
 * field, takes no focus, so the slider is told to take it when the thumb is shown.
 */
export function FormSlider({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: SliderFieldProps) {
	const [focusMissed, setFocusMissed] = useState(false);
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
			focus: (thumb) => {
				thumb.focus();
				const { activeElement } = thumb.getRootNode() as Document | ShadowRoot;
				if (activeElement !== thumb) setFocusMissed(true);
			},
		});

	const sliderValue = typeof value === 'number' ? value : (config.min ?? 0);
	const labelId = `${fieldProps.id}-label`;

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			labelId={labelId}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={error}
			errorProps={errorProps}
			style={containerStyles}
		>
			<div className="flex items-center gap-4">
				<Slider
					{...fieldProps}
					label={config.label || config.name}
					aria-labelledby={labelId}
					min={config.min ?? 0}
					max={config.max ?? 100}
					step={config.step ?? 1}
					value={sliderValue}
					onChange={onChange}
					orientation={config.orientation}
					autoFocus={config.autoFocus || focusMissed}
				/>
				<span className="text-sm font-medium text-gray-700 min-w-12">{sliderValue}</span>
			</div>
		</FieldGroup>
	);
}
