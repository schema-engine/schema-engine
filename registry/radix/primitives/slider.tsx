'use client';

import { Slider as SliderPrimitive } from 'radix-ui';
import { useEffect, useImperativeHandle, useRef, type ComponentProps, type Ref, type RefObject } from 'react';
import { cn } from '@/lib/utils';

/**
 * The element of the thumb, which gives the focus to `target` when `wantsFocus` was said before the thumb was shown.
 *
 * @remarks
 * A Radix slider takes `autoFocus` only on a root that cannot take focus, and hides the thumb (`display: none`) until it
 * knows which value the thumb holds, after the effects of the mount. `aria-valuenow` is that value.
 *
 * The wish is dropped when the user has moved the focus elsewhere while the thumb was hidden.
 */
function ThumbElement({
	target,
	wantsFocus,
	...props
}: ComponentProps<'span'> & { target: RefObject<HTMLElement | null>; wantsFocus: boolean }) {
	const shown = props['aria-valuenow'] !== undefined;
	const askedFrom = useRef<Element | null>(null);
	const focused = useRef(false);
	useEffect(() => {
		const element = target.current;
		if (!element || !wantsFocus || focused.current) return;
		const { activeElement, body } = element.ownerDocument;
		if (!shown) {
			askedFrom.current = activeElement;
			return;
		}
		focused.current = true;
		if (!askedFrom.current || activeElement === askedFrom.current || activeElement === body) element.focus();
	}, [shown, target, wantsFocus]);

	return <span {...props} />;
}

type SliderProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'dir' | 'onChange' | 'ref'> & {
	/** The text of the field's label, for a library that names a thumb from a string. */
	label: string;
	value: number;
	onChange: (value: number) => void;
	min?: number;
	max?: number;
	step?: number;
	orientation?: 'horizontal' | 'vertical';
	disabled?: boolean;
	name?: string;
	/** Focuses the thumb once it is shown; it may turn on while the thumb is still hidden. */
	autoFocus?: boolean;
	/** The thumb's focus target, the element a screen reader lands on. */
	ref?: Ref<HTMLElement>;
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
	const thumb = useRef<HTMLSpanElement>(null);
	useImperativeHandle(ref, () => thumb.current!, []);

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
				asChild
				ref={thumb}
				data-slot="slider-thumb"
				aria-labelledby={labelledBy}
				aria-describedby={describedBy}
				aria-invalid={invalid}
				aria-readonly={readOnly}
				className="block size-4 shrink-0 rounded-full border border-primary bg-white shadow-sm ring-ring/50 transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
			>
				<ThumbElement target={thumb} wantsFocus={Boolean(autoFocus)} />
			</SliderPrimitive.Thumb>
		</SliderPrimitive.Root>
	);
}

export { Slider };
