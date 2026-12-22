'use client';

import { Slider as SliderPrimitive } from 'radix-ui';
import { useCallback, useEffect, useRef, useState, type ComponentProps, type Ref } from 'react';
import { cn } from '@/lib/utils';

/**
 * Focuses the thumb once it has been placed, and hands it to `ref` too.
 *
 * @remarks
 * A Radix slider takes `autoFocus` only on a root that cannot take focus. It waits for the first frame, because the
 * thumb is hidden until Radix has placed it, after the effects of the mount.
 */
function useThumbRef(ref: Ref<HTMLSpanElement> | undefined, autoFocus: boolean | undefined) {
	const thumb = useRef<HTMLSpanElement>(null);
	const [focusOnMount] = useState(autoFocus);
	useEffect(() => {
		if (!focusOnMount) return;
		const frame = requestAnimationFrame(() => thumb.current?.focus());
		return () => cancelAnimationFrame(frame);
	}, [focusOnMount]);
	return useCallback(
		(element: HTMLSpanElement | null) => {
			thumb.current = element;
			return typeof ref === 'function' ? ref(element) : undefined;
		},
		[ref],
	);
}

type SliderProps = Omit<
	ComponentProps<typeof SliderPrimitive.Root>,
	'value' | 'defaultValue' | 'onValueChange' | 'onChange' | 'ref'
> & {
	/** The text of the field's label, for a library that names a thumb from a string. */
	label: string;
	value: number;
	onChange: (value: number) => void;
	/** The thumb's focus target, the element a screen reader lands on. */
	ref?: Ref<HTMLSpanElement>;
};

/**
 * A slider of one value over Radix's own parts.
 *
 * @remarks
 * It does not render the app's `ui/slider`: Radix names a thumb only from the thumb's own props, and shadcn's `slider`
 * passes none to the thumbs it renders, so the thumb, which is what a screen reader lands on, had no name. The classes
 * are those of shadcn's `slider`; change them here to match your theme.
 */
function Slider({
	label: _label,
	autoFocus,
	value,
	onChange,
	ref,
	className,
	'aria-labelledby': labelledBy,
	'aria-describedby': describedBy,
	'aria-invalid': invalid,
	'aria-readonly': readOnly,
	...props
}: SliderProps) {
	const thumbRef = useThumbRef(ref, autoFocus);

	return (
		<SliderPrimitive.Root
			data-slot="slider"
			{...props}
			value={[value]}
			onValueChange={([next]) => onChange(next as number)}
			className={cn(
				'relative flex w-full flex-1 touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
				className,
			)}
		>
			<SliderPrimitive.Track
				data-slot="slider-track"
				className="relative grow overflow-hidden rounded-full bg-muted data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
			>
				<SliderPrimitive.Range
					data-slot="slider-range"
					className="absolute bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
				/>
			</SliderPrimitive.Track>
			<SliderPrimitive.Thumb
				ref={thumbRef}
				data-slot="slider-thumb"
				aria-labelledby={labelledBy}
				aria-describedby={describedBy}
				aria-invalid={invalid}
				aria-readonly={readOnly}
				className="block size-4 shrink-0 rounded-full border border-primary bg-white shadow-sm ring-ring/50 transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
			/>
		</SliderPrimitive.Root>
	);
}

export { Slider };
