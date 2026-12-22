'use client';

import { Field } from '@base-ui/react/field';
import { Slider as SliderPrimitive } from '@base-ui/react/slider';
import type { ComponentProps, Ref } from 'react';
import { cn } from '@/lib/utils';

type SliderProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'ref'> & {
	value: number;
	onChange: (value: number) => void;
	min?: number;
	max?: number;
	step?: number;
	orientation?: 'horizontal' | 'vertical';
	disabled?: boolean;
	name?: string;
	/** The thumb's focus target, the element a screen reader lands on. */
	ref?: Ref<HTMLInputElement>;
};

/**
 * A slider of one value over Base UI's own parts.
 *
 * @remarks
 * It does not render the app's `ui/slider`: Base UI takes what describes a slider and its `ref` only from the thumb's
 * own props, and shadcn's `slider` passes none to the thumbs it renders, so the thumb, which is what a screen reader
 * lands on, had no description, was never said to be invalid and was not focused by a failed submit or `setFocus`. The
 * classes are those of shadcn's `slider`, but for the focus ring: what takes the focus is the input inside the thumb.
 * Change them here to match your theme. `Field.Root` is how Base UI marks the thumb invalid.
 *
 * A read-only slider keeps its value but does not say it is read-only: Base UI passes no `aria-readonly` to the input,
 * and the slider's root is a `group`, a role that takes none.
 */
function Slider({
	value,
	onChange,
	ref,
	className,
	'aria-describedby': describedBy,
	'aria-invalid': invalid,
	'aria-readonly': _readOnly,
	...props
}: SliderProps) {
	return (
		<Field.Root invalid={Boolean(invalid)} className={cn('flex-1', className)}>
			<SliderPrimitive.Root
				data-slot="slider"
				{...props}
				value={[value]}
				onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
				thumbAlignment="edge"
				className="w-full data-[orientation=vertical]:h-full"
			>
				<SliderPrimitive.Control className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col">
					<SliderPrimitive.Track
						data-slot="slider-track"
						className="relative grow overflow-hidden rounded-full bg-border select-none data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
					>
						<SliderPrimitive.Indicator
							data-slot="slider-range"
							className="bg-primary select-none data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
						/>
					</SliderPrimitive.Track>
					<SliderPrimitive.Thumb
						inputRef={ref}
						data-slot="slider-thumb"
						aria-describedby={describedBy}
						className="relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/50 transition-[color,box-shadow] select-none after:absolute after:-inset-2 hover:ring-3 has-focus-visible:ring-3 active:ring-3"
					/>
				</SliderPrimitive.Control>
			</SliderPrimitive.Root>
		</Field.Root>
	);
}

export { Slider };
