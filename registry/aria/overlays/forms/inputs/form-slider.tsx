import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import { Slider } from '@/components/ui/slider';
import type { SliderFieldProps } from '@/components/schema-engine/forms/inputs/form-slider.types';

/**
 * @remarks `autoFocus` has no effect: shadcn's `Slider` renders its thumbs itself and React Aria's `Slider` takes no `autoFocus`.
 */
export function FormSlider({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: SliderFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const sliderValue = typeof value === 'number' ? value : config.min || 0;

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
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
					id={config.id}
					aria-label={config.label || config.name}
					aria-describedby={fieldProps['aria-describedby']}
					minValue={config.min || 0}
					maxValue={config.max || 100}
					step={config.step || 1}
					value={sliderValue}
					onChange={onChange}
					isDisabled={fieldProps.disabled}
					orientation={config.orientation}
					className="flex-1"
				/>
				<span className="text-sm font-medium text-gray-700 min-w-12">{sliderValue}</span>
			</div>
		</FieldGroup>
	);
}
