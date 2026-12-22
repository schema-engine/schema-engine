import { useCallback, useEffect, useRef, useState } from 'react';
import { Slider } from 'radix-ui';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import type { SliderFieldProps } from '@/components/schema-engine/forms/inputs/form-slider.types';

/**
 * A slider field over Radix's own parts.
 *
 * @remarks
 * This port does not render the app's `ui/slider`: Radix names a thumb only from the thumb's own props, and shadcn's
 * `slider` passes none to the thumbs it renders, so the thumb, which is what a screen reader lands on, had no name. The
 * classes are those of shadcn's `slider`; change them here to match your theme. The thumb also takes what describes the
 * field and the field's `ref`, so a failed submit and `setFocus` focus it.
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
	const {
		ref,
		'aria-describedby': describedBy,
		'aria-invalid': invalid,
		'aria-readonly': readOnly,
		...rootProps
	} = fieldProps;
	/**
	 * The slider's root takes `autoFocus` but no focus, so the thumb is focused here. It waits for the first frame,
	 * because Radix hides the thumb until it has placed it, after the effects of the mount.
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
				<Slider.Root
					data-slot="slider"
					{...rootProps}
					min={config.min || 0}
					max={config.max || 100}
					step={config.step || 1}
					value={[sliderValue]}
					onValueChange={([next]) => onChange(next as number)}
					orientation={config.orientation}
					className="relative flex w-full flex-1 touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col"
				>
					<Slider.Track
						data-slot="slider-track"
						className="relative grow overflow-hidden rounded-full bg-muted data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
					>
						<Slider.Range
							data-slot="slider-range"
							className="absolute bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
						/>
					</Slider.Track>
					<Slider.Thumb
						ref={thumbRef}
						data-slot="slider-thumb"
						aria-labelledby={labelId}
						aria-describedby={describedBy}
						aria-invalid={invalid}
						aria-readonly={readOnly}
						className="block size-4 shrink-0 rounded-full border border-primary bg-white shadow-sm ring-ring/50 transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
					/>
				</Slider.Root>
				<span className="text-sm font-medium text-gray-700 min-w-12">{sliderValue}</span>
			</div>
		</FieldGroup>
	);
}
