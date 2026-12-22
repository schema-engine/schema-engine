'use client';

import { Field } from '@base-ui/react/field';
import { Slider as SliderPrimitive } from '@base-ui/react/slider';
import { useEffect, useImperativeHandle, useRef, type ComponentProps, type Ref, type RefObject } from 'react';
import { cn } from '@/lib/utils';

/**
 * The element of the thumb, which gives the focus to `target` when `wantsFocus` was said before the thumb was shown.
 *
 * @remarks
 * A Base UI slider takes `autoFocus` only on a root that cannot take focus, and hides the thumb (`visibility: hidden`)
 * until it has measured the track, after the effects of the mount. The style it renders the thumb with says so.
 *
 * The wish is dropped when the user has moved the focus elsewhere while the thumb was hidden.
 */
function ThumbElement({
	target,
	wantsFocus,
	...props
}: ComponentProps<'div'> & { target: RefObject<HTMLElement | null>; wantsFocus: boolean }) {
	const shown = props.style?.visibility !== 'hidden';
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

	return <div {...props} />;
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
	label: _label,
	autoFocus,
	value,
	onChange,
	ref,
	className,
	'aria-describedby': describedBy,
	'aria-invalid': invalid,
	'aria-readonly': _readOnly,
	...props
}: SliderProps) {
	const input = useRef<HTMLInputElement>(null);
	useImperativeHandle(ref, () => input.current!, []);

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
						render={<ThumbElement target={input} wantsFocus={Boolean(autoFocus)} />}
						inputRef={input}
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
