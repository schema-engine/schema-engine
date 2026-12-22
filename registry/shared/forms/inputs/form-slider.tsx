import { useCallback, useEffect, useRef, useState } from 'react';
import { Slider } from '@/components/ui/schema-engine/components/slider';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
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
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});

	const { ref, ...sliderProps } = fieldProps;
	/**
	 * The sliders under the ports take no `autoFocus` on their thumb, so it is focused here. It waits for the first
	 * frame, because they hide the thumb until they have placed it, after the effects of the mount.
	 */
	const thumb = useRef<HTMLElement>(null);
	const thumbRef = useCallback(
		(element: HTMLElement | null) => {
			thumb.current = element;
			return ref(element);
		},
		[ref],
	);
	const [autoFocus] = useState(config.autoFocus);
	useEffect(() => {
		if (!autoFocus) return;
		const frame = requestAnimationFrame(() => thumb.current?.focus());
		return () => cancelAnimationFrame(frame);
	}, [autoFocus]);
	const sliderValue = typeof value === 'number' ? value : config.min || 0;
	const labelId = `${config.id}-label`;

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
					{...sliderProps}
					ref={thumbRef}
					aria-labelledby={labelId}
					min={config.min || 0}
					max={config.max || 100}
					step={config.step || 1}
					value={sliderValue}
					onChange={onChange}
					orientation={config.orientation}
				/>
				<span className="text-sm font-medium text-gray-700 min-w-12">{sliderValue}</span>
			</div>
		</FieldGroup>
	);
}
