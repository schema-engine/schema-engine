'use client';

import { useImperativeHandle, useRef, type ComponentProps, type Ref } from 'react';
import { Slider as SliderPrimitive, SliderFill, SliderThumb, SliderTrack } from 'react-aria-components';
import { cn } from '@/lib/utils';

type SliderProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'ref'> & {
	/** The text of the field's label, which React Aria names the thumb by. */
	label: string;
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
 * A slider of one value over React Aria's own parts.
 *
 * @remarks
 * It does not render the app's `ui/slider`: React Aria takes what focuses a slider and marks it invalid only from the
 * thumb's own props, and shadcn's `slider` passes none to the thumbs it renders. The classes are those of shadcn's
 * `slider`, but for the focus ring: React Aria focuses the input inside the thumb and says so on the thumb with
 * `data-focus-visible`. Change them here to match your theme.
 *
 * The thumb is marked invalid through `isInvalid`, which react-aria's types mark deprecated and which is its only way
 * to say it. React Aria has no read-only slider: a read-only one keeps its value but does not say it is read-only.
 */
function Slider({
	label,
	value,
	onChange,
	ref,
	className,
	min,
	max,
	disabled,
	name,
	autoFocus,
	'aria-labelledby': _labelledBy,
	'aria-invalid': invalid,
	'aria-readonly': _readOnly,
	...props
}: SliderProps) {
	const input = useRef<HTMLInputElement>(null);
	useImperativeHandle(ref, () => input.current!, []);

	return (
		<SliderPrimitive
			data-slot="slider"
			{...props}
			aria-label={label}
			value={value}
			onChange={(next) => onChange(next as number)}
			minValue={min}
			maxValue={max}
			isDisabled={disabled}
			className={cn(
				'group relative flex w-full flex-1 touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
				className,
			)}
		>
			<SliderTrack
				data-slot="slider-track"
				className="relative grow overflow-hidden rounded-full bg-muted select-none data-[orientation=horizontal]:h-1 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1"
			>
				<SliderFill
					data-slot="slider-range"
					className="absolute bg-primary select-none data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
				/>
			</SliderTrack>
			<SliderThumb
				data-slot="slider-thumb"
				inputRef={input}
				name={name}
				autoFocus={autoFocus}
				isInvalid={Boolean(invalid)}
				className="relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/50 transition-[color,box-shadow] select-none group-data-[orientation=horizontal]:top-1/2 group-data-[orientation=vertical]:left-1/2 after:absolute after:-inset-2 hover:ring-3 data-focus-visible:ring-3 active:ring-3 data-disabled:pointer-events-none data-disabled:opacity-50"
			/>
		</SliderPrimitive>
	);
}

export { Slider };
