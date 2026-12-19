import type { DerivedReference } from '../derivations/reference.js';

/**
 * The key a normalized field element keeps the reference of its bound `defaultValue` under.
 *
 * @remarks
 * Normalization moves a `defaultValue` that reads a derivation out of the element, so every reader that expects a value
 * (the start values, the number step base, a widget, server markup) sees no default, and only the runtime reads the
 * binding. The mark is not enumerable, as the value declaration is not, and neither is the `toJSON` beside it: a spread
 * copy or a `structuredClone` of the element drops the binding, with nothing to say it had one. `JSON.stringify` of the
 * element itself writes the reference back at `defaultValue`, so a config that travelled as JSON binds again when it is
 * validated.
 */
export const BOUND_DEFAULT: unique symbol = Symbol.for('@schema-engine/forms.bound-default');

/** The reference a normalized field element binds its default to, or `undefined` when it binds none. */
export function boundDefaultOf(element: object): DerivedReference | undefined {
	return (element as { readonly [BOUND_DEFAULT]?: DerivedReference })[BOUND_DEFAULT];
}

/** The element as a document writes it: with the reference of a bound default back at `defaultValue`. */
export function authoredElement<TElement extends object>(element: TElement): TElement {
	const reference = boundDefaultOf(element);
	return reference ? { ...element, defaultValue: reference } : element;
}
