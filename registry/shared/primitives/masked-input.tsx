'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { applyMaskEdit, parseMaskPattern, type MaskDefinitions } from './mask-format';

type MaskedInputProps = Omit<React.ComponentProps<'input'>, 'onChange' | 'value' | 'defaultValue'> & {
	mask: string;
	defaultMaskValue?: string;
	unmask?: boolean;
	definitions?: MaskDefinitions;
	onAccept?: (value: string) => void;
	onChange?: (value: string) => void;
};

/**
 * A text input that formats what is typed, pasted or deleted by a fixed-width pattern.
 *
 * @remarks
 * `onAccept` and `onChange` receive the masked text, or with `unmask` the slot characters without the separators,
 * each time it changes. The input keeps its own text and caret, so a `defaultMaskValue` is formatted once. While an
 * IME composes, the text is left alone, since rewriting it would cancel the composition; it is formatted when the
 * composition ends.
 */
function MaskedInput({
	className,
	mask,
	defaultMaskValue = '',
	unmask,
	definitions,
	onAccept,
	onChange,
	onInput,
	onCompositionEnd,
	ref,
	...props
}: MaskedInputProps) {
	const tokens = React.useMemo(() => parseMaskPattern(mask, definitions), [mask, definitions]);
	const inputRef = React.useRef<HTMLInputElement>(null);
	const [initial] = React.useState(() =>
		applyMaskEdit({ raw: defaultMaskValue, caret: defaultMaskValue.length }, tokens),
	);
	const shown = React.useRef(initial.value);
	const reported = React.useRef(unmask ? initial.unmasked : initial.value);
	React.useImperativeHandle(ref, () => inputRef.current!);

	React.useLayoutEffect(() => {
		const input = inputRef.current;
		if (!input) return;
		const { value } = applyMaskEdit({ raw: input.value, caret: input.value.length }, tokens);
		if (input.value !== value) input.value = value;
		shown.current = value;
	}, [tokens]);

	const commit = (input: HTMLInputElement, direction?: 'backward' | 'forward') => {
		const result = applyMaskEdit(
			{
				raw: input.value,
				caret: input.selectionStart ?? input.value.length,
				deletion: direction ? { direction, previous: shown.current } : undefined,
			},
			tokens,
		);

		if (input.value !== result.value) input.value = result.value;
		if (input.selectionStart !== result.caret) input.setSelectionRange(result.caret, result.caret);
		shown.current = result.value;

		const next = unmask ? result.unmasked : result.value;
		if (next === reported.current) return;
		reported.current = next;
		onAccept?.(next);
		onChange?.(next);
	};

	const handleInput = (event: React.InputEvent<HTMLInputElement>) => {
		const { inputType, isComposing } = event.nativeEvent;
		if (!isComposing) {
			commit(
				event.currentTarget,
				inputType === 'deleteContentBackward'
					? 'backward'
					: inputType === 'deleteContentForward'
						? 'forward'
						: undefined,
			);
		}
		onInput?.(event);
	};

	const handleCompositionEnd = (event: React.CompositionEvent<HTMLInputElement>) => {
		commit(event.currentTarget);
		onCompositionEnd?.(event);
	};

	return (
		<input
			data-se-control
			{...props}
			ref={inputRef}
			defaultValue={initial.value}
			onInput={handleInput}
			onCompositionEnd={handleCompositionEnd}
			data-slot="masked-input"
			className={cn(
				'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
				className,
			)}
		/>
	);
}

export { MaskedInput };
export type { MaskedInputProps };
