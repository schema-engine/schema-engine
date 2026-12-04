import { useCallback, useEffect, useRef } from 'react';
import type { FocusEvent } from 'react';
import { useFormStateContext } from './context.js';
import type { FieldFocusProps } from './types.js';

/** What an application hears of a visit to the field. */
export interface FieldFocusHandlers {
	onFocus?: () => void;
	onBlur?: () => void;
}

/**
 * The focus and blur of one field, reported once per visit.
 *
 * @remarks
 * Spread on the element that holds the field's controls, since React's `onFocus` and `onBlur` bubble. A move of
 * focus between two controls of the field is not a blur, and neither is one into a popup the field renders, which
 * is a portal: a portal's events reach its React ancestors, so the field's own handler hears the popup take focus.
 * `relatedTarget` says where focus went, but not whose element that is. When it is outside the field's elements
 * the blur waits for the document's `focusin` that follows, which a React ancestor has already handled if the
 * element is the field's, and reports the blur when that focus did not reach this field.
 *
 * A blur is reported even when no focus came before it: a control that took focus before the form hydrated has
 * never told the field, and the form must still learn the user left it.
 */
export function useFieldFocus(path: string, handlers: FieldFocusHandlers): FieldFocusProps {
	const { fields } = useFormStateContext();
	const visiting = useRef(false);
	const lastFocus = useRef<Event | undefined>(undefined);
	const stopWaiting = useRef<(() => void) | undefined>(undefined);
	const heard = useRef(handlers);
	useEffect(() => {
		heard.current = handlers;
	});

	const leave = useCallback(() => {
		visiting.current = false;
		fields.leave(path);
		heard.current.onBlur?.();
	}, [fields, path]);

	useEffect(() => () => stopWaiting.current?.(), []);

	const onFocus = useCallback(
		(event: FocusEvent<HTMLElement>) => {
			lastFocus.current = event.nativeEvent;
			if (visiting.current) return;
			visiting.current = true;
			fields.enter(path);
			heard.current.onFocus?.();
		},
		[fields, path],
	);

	const onBlur = useCallback(
		(event: FocusEvent<HTMLElement>) => {
			const next = event.relatedTarget;
			if (next instanceof Node && event.currentTarget.contains(next)) return;
			if (next === null) return leave();
			stopWaiting.current?.();
			const document = event.currentTarget.ownerDocument;
			const settle = (focusin: Event): void => {
				stopWaiting.current = undefined;
				if (focusin !== lastFocus.current) leave();
			};
			document.addEventListener('focusin', settle, { once: true });
			stopWaiting.current = () => document.removeEventListener('focusin', settle);
		},
		[leave],
	);

	return { onFocus, onBlur };
}
