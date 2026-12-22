import { Field } from '@base-ui/react/field';
import { Slider } from '@base-ui/react/slider';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import type { SliderFieldProps } from './form-slider.types';

/**
 * A slider field over Base UI's own parts.
 *
 * @remarks
 * This port does not render the app's `ui/slider`: Base UI takes what describes a slider and its `ref` only from the
 * thumb's own props, and shadcn's `slider` passes none to the thumbs it renders, so the thumb, which is what a screen
 * reader lands on, had no description, was never said to be invalid and was not focused by a failed submit or
 * `setFocus`. The classes are those of shadcn's `slider`; change them here to match your theme. `Field.Root` is how
 * Base UI marks the thumb invalid. Base UI puts no `aria-readonly` on the thumb, so the slider's group carries it.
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

	const { ref, 'aria-describedby': describedBy, 'aria-invalid': invalid, ...rootProps } = fieldProps;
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
				<Field.Root invalid={Boolean(invalid)} className="flex-1">
					<Slider.Root
						data-slot="slider"
						{...rootProps}
						aria-labelledby={labelId}
						min={config.min || 0}
						max={config.max || 100}
						step={config.step || 1}
						value={[sliderValue]}
						onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
						orientation={config.orientation}
						autoFocus={config.autoFocus}
						thumbAlignment="edge"
						className="w-full data-[orientation=vertical]:h-full"
					>
						<Slider.Control className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col">
							<Slider.Track
								data-slot="slider-track"
								className="relative grow overflow-hidden rounded-full bg-border select-none data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
							>
								<Slider.Indicator
									data-slot="slider-range"
									className="bg-primary select-none data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
								/>
							</Slider.Track>
							<Slider.Thumb
								inputRef={ref}
								data-slot="slider-thumb"
								aria-describedby={describedBy}
								className="relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/50 transition-[color,box-shadow] select-none after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
							/>
						</Slider.Control>
					</Slider.Root>
				</Field.Root>
				<span className="text-sm font-medium text-gray-700 min-w-12">{sliderValue}</span>
			</div>
		</FieldGroup>
	);
}
