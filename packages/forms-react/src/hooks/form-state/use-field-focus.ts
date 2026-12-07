import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFormStateContext } from './context.js';
import type { FieldVisitListener } from './field-registry.js';
import type { FieldFocusProps } from './types.js';

/** What an application hears of a visit to the field, and how it moves focus into the field. */
export interface FieldFocusHandlers {
	onFocus?: () => void;
	onBlur?: () => void;
	focus?: (element: HTMLElement) => void;
}

/**
 * What a field tells its application about a visit, as the one object that is the field's identity.
 *
 * @remarks The same object for the life of the field, whatever its path or handlers are, so the registry follows the field to its new path when its row moves, and finds the field again at mount.
 */
export function useFieldVisitListener(handlers: FieldFocusHandlers): FieldVisitListener {
	const heard = useRef(handlers);
	useEffect(() => {
		heard.current = handlers;
	});
	const [listener] = useState<FieldVisitListener>(() => ({
		onFocus: () => heard.current.onFocus?.(),
		onBlur: () => heard.current.onBlur?.(),
		focus: (element) => (heard.current.focus ? heard.current.focus(element) : element.focus()),
	}));
	return listener;
}

/**
 * The focus and blur of one field, reported once per visit.
 *
 * @remarks
 * Spread on the element that holds the field's controls, since React's `onFocus` and `onBlur` bubble. The field
 * only reports what it heard: the form's field registry owns which field React is in, so a move between two
 * fields is always the blur of the first and then the focus of the second, and a move between two controls of
 * one field, or into a popup it renders in a portal (whose events reach its React ancestors), is neither. The
 * listener it hands the registry is the field's identity and outlives a change of its path, so a field that
 * moves with its row is still the one the user is in.
 *
 * The field's life is the listener's: when the field unmounts in the middle of its visit, the registry tells the
 * container it was left, whether or not the widget forwarded the field's `ref` to a control.
 */
export function useFieldFocus(path: string, listener: FieldVisitListener): FieldFocusProps {
	const { fields } = useFormStateContext();
	useLayoutEffect(() => fields.mountField(listener), [fields, listener]);
	return useMemo(
		() => ({
			onFocus: (event) => fields.claim(path, event.nativeEvent, listener),
			onBlur: (event) => fields.release(path, event.nativeEvent, listener, event.currentTarget),
		}),
		[fields, path, listener],
	);
}
