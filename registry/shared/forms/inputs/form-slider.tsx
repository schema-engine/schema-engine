import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField, combineHandlers } from '@schema-engine/forms-react/hooks';
import { Slider } from '@/components/ui/slider';
import type { SliderFieldProps } from './form-slider.types';

export function FormSlider({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: SliderFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const sliderValue = typeof value === 'number' ? [value] : [config.min || 0];
	const labelId = `${config.id}-label`;

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={config.id}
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
					aria-labelledby={labelId}
					min={config.min || 0}
					max={config.max || 100}
					step={config.step || 1}
					value={sliderValue}
					onValueChange={(values: number | readonly number[]) => {
						const val = Array.isArray(values) ? values[0] : values;
						if (!fieldProps.readOnly) combineHandlers(onChange, propsOnChange)(val);
					}}
					orientation={config.orientation}
					autoFocus={config.autoFocus}
					className="flex-1"
				/>
				<span className="text-sm font-medium text-gray-700 min-w-12">{sliderValue[0]}</span>
			</div>
		</FieldGroup>
	);
}
