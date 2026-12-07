'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import {
	applyMaskEdit,
	formatUnmaskedValue,
	parseMaskPattern,
	type MaskDefinitions,
	type MaskResult,
	type MaskToken,
	type MaskSelection,
} from './mask-format';

type MaskedInputProps = Omit<React.ComponentProps<'input'>, 'onChange' | 'value' | 'defaultValue'> & {
	mask: string;
	defaultMaskValue?: string;
	/**
	 * The value the form holds, as `onAccept` reports it.
	 *
	 * @remarks A value other than the one the input last reported, such as one a reset or the application wrote, is
	 * formatted into the input without being reported back. It takes the place of `defaultMaskValue`.
	 */
	value?: string;
	unmask?: boolean;
	definitions?: MaskDefinitions;
	onAccept?: (value: string) => void;
	onChange?: (value: string) => void;
};

/**
 * The direction an `input` event deletes in, or `undefined` for an insertion.
 *
 * @remarks Every deletion is read as one: a cut, a drag and a word delete remove a range, and only a collapsed
 * deletion that the browser aimed at a separator uses the direction to pick the slot character it falls through to.
 */
function deletionDirection(inputType: string | undefined): 'backward' | 'forward' | undefined {
	if (!inputType?.startsWith('delete')) return undefined;
	return inputType.includes('Backward') ? 'backward' : 'forward';
}

function definitionKey(definitions: MaskDefinitions | undefined): string {
	const keys = Object.keys(definitions ?? {}).sort();
	return JSON.stringify(
		keys.map((key) => {
			const expression = definitions?.[key];
			return [key, typeof expression === 'string' ? [expression] : [expression?.source, expression?.flags]];
		}),
	);
}

/** What the input shows for a value: the masked display of `text`, read as slot characters with `unmask`. */
function formatText(text: string, tokens: MaskToken[], unmask: boolean | undefined): MaskResult {
	return unmask ? formatUnmaskedValue(text, tokens) : applyMaskEdit({ raw: text, caret: text.length }, tokens);
}

/**
 * A text input that formats what is typed, pasted or deleted by a fixed-width pattern.
 *
 * @remarks
 * `onAccept` and `onChange` receive the masked text, or with `unmask` the slot characters without the separators,
 * each time it changes. The input keeps its own text and caret, so a `defaultMaskValue` is formatted once; a `value`
 * is formatted again whenever it differs from what the input last reported. While an
 * IME composes, the text is left alone, since rewriting it would cancel the composition; it is formatted when the
 * composition ends.
 */
function MaskedInput({
	className,
	mask,
	defaultMaskValue = '',
	value,
	unmask,
	definitions,
	onAccept,
	onChange,
	onInput,
	onCompositionEnd,
	ref,
	...props
}: MaskedInputProps) {
	const key = definitionKey(definitions);
	const [pattern, setPattern] = React.useState(() => ({ mask, key, tokens: parseMaskPattern(mask, definitions) }));
	if (pattern.mask !== mask || pattern.key !== key) {
		setPattern({ mask, key, tokens: parseMaskPattern(mask, definitions) });
	}
	const { tokens } = pattern;
	const inputRef = React.useRef<HTMLInputElement>(null);
	/** @remarks Native `beforeinput` captures the selection for paste and deletion as well as typing. */
	const beforeEdit = React.useRef<MaskSelection | undefined>(undefined);
	/** @remarks The selection when an IME composition starts, so its commit is read as one insertion. */
	const beforeComposition = React.useRef<MaskSelection | undefined>(undefined);
	const [initial] = React.useState(() => formatText(value ?? defaultMaskValue, tokens, unmask));
	const shown = React.useRef(initial);
	const reported = React.useRef(unmask ? initial.unmasked : initial.value);
	const appliedTokens = React.useRef(tokens);
	/**
	 * @remarks The handle is the input itself, set once: without the empty list React would detach and attach the ref
	 * on every render, and a field registry that registers the control on attach re-reports its validity each time.
	 */
	React.useImperativeHandle(ref, () => inputRef.current!, []);

	React.useLayoutEffect(() => {
		const input = inputRef.current;
		if (!input || value === undefined || value === reported.current) return;
		const result = formatText(value, tokens, unmask);
		shown.current = result;
		reported.current = unmask ? result.unmasked : result.value;
		if (input.value !== result.value) input.value = result.value;
	}, [value, tokens, unmask]);

	React.useLayoutEffect(() => {
		const input = inputRef.current;
		if (!input) return undefined;

		const selection = (): MaskSelection | undefined => {
			const { value: text, selectionStart, selectionEnd } = input;
			return selectionStart === null || selectionEnd === null
				? undefined
				: { value: text, start: selectionStart, end: selectionEnd };
		};
		const capture = () => {
			beforeEdit.current = selection();
		};
		const captureComposition = () => {
			beforeComposition.current = selection();
		};
		input.addEventListener('beforeinput', capture);
		input.addEventListener('compositionstart', captureComposition);
		return () => {
			input.removeEventListener('beforeinput', capture);
			input.removeEventListener('compositionstart', captureComposition);
		};
	}, []);

	const report = React.useCallback(
		(result: MaskResult) => {
			shown.current = result;
			const next = unmask ? result.unmasked : result.value;
			if (next === reported.current) return;
			reported.current = next;
			onAccept?.(next);
			onChange?.(next);
		},
		[unmask, onAccept, onChange],
	);

	React.useLayoutEffect(() => {
		const input = inputRef.current;
		if (!input || appliedTokens.current === tokens) return;
		appliedTokens.current = tokens;
		beforeEdit.current = undefined;
		beforeComposition.current = undefined;
		const result = formatUnmaskedValue(shown.current.unmasked, tokens);
		if (input.value !== result.value) input.value = result.value;
		report(result);
	}, [tokens, report]);

	const commit = (input: HTMLInputElement, before?: MaskSelection, direction?: 'backward' | 'forward') => {
		const { selectionStart } = input;
		const result = applyMaskEdit(
			{
				raw: input.value,
				caret: selectionStart ?? input.value.length,
				before,
				deletion: direction ? { direction, previous: before?.value ?? shown.current.value } : undefined,
			},
			tokens,
		);

		if (input.value !== result.value) input.value = result.value;
		if (selectionStart !== null && (input.selectionStart !== result.caret || input.selectionEnd !== result.caret)) {
			input.setSelectionRange(result.caret, result.caret);
		}
		report(result);
	};

	const handleInput = (event: React.InputEvent<HTMLInputElement>) => {
		const { inputType, isComposing } = event.nativeEvent;
		const before = beforeEdit.current;
		beforeEdit.current = undefined;
		if (!isComposing) {
			commit(
				event.currentTarget,
				inputType?.startsWith('insert') || inputType?.startsWith('delete') ? before : undefined,
				deletionDirection(inputType),
			);
		}
		onInput?.(event);
	};

	const handleCompositionEnd = (event: React.CompositionEvent<HTMLInputElement>) => {
		const before = beforeComposition.current;
		beforeEdit.current = undefined;
		beforeComposition.current = undefined;
		commit(event.currentTarget, before);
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
