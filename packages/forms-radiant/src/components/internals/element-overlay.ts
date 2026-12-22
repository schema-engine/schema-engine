import type { ElementPlace } from '../../contexts/form-engine-owner.js';
import { isRenderedRequired } from '../../lib/field-rules.js';
import type { RenderedConstraints } from '../../lib/participation-snapshot.js';

/** What the form's state says of a field, as a render composes it. */
type FormState = Pick<RenderedConstraints, 'shouldDisable' | 'isRequired'>;

/** The tag of the host that shows or hides an element. */
export const ELEMENT_HOST_TAG = 'se-element';

/** The tag of the host that also renders its element again when what it was given changes. */
export const LIVE_ELEMENT_HOST_TAG = 'se-live-element';

/**
 * What a renderer adds to an element's authored props when it renders it: a rendered name, id and row identity, the
 * state a container gave it, and the start value of its field.
 *
 * @remarks `unset` names the keys the renderer removed, which JSON cannot carry as `undefined`.
 */
export interface ElementOverlay {
	readonly set: Readonly<Record<string, unknown>>;
	readonly unset: readonly string[];
	/** The disabled and required state the form held for the element in the render that printed its host. */
	readonly printed?: { readonly disabled: boolean; readonly required: boolean };
	readonly place?: ElementPlace;
}

/** Whether `JSON.stringify` and `JSON.parse` give `value` back as it is: plain data of strings, numbers and booleans. */
const isJsonValue = (value: unknown): boolean =>
	value === null ||
	['string', 'number', 'boolean'].includes(typeof value) ||
	(typeof value === 'object' &&
		[Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(value)) &&
		Object.values(value).every(isJsonValue));

/**
 * The keys of `rendered` that differ from `authored`, as an overlay for a live host to apply to the props
 * it resolves.
 *
 * @remarks
 * A bound key is never in it: the result a derivation answers owns it, so a start value cannot stand in for the
 * reference before it is resolved. Nor is a value JSON cannot give back as it is (a bigint, a `Date`, a class instance): the
 * host renders its element with what the config wrote at that key, and the container's value reaches the field as it does
 * for any other. A bigint in `defaultValues` is still refused where `se-form-instance` serializes them.
 */
export function overlayOf(
	authored: Readonly<Record<string, unknown>>,
	rendered: Readonly<Record<string, unknown>>,
	bound: readonly string[],
): ElementOverlay {
	const set: Record<string, unknown> = {};
	const unset: string[] = [];
	for (const key of new Set([...Object.keys(authored), ...Object.keys(rendered)])) {
		if (bound.includes(key) || authored[key] === rendered[key]) continue;
		if (rendered[key] === undefined) unset.push(key);
		else if (isJsonValue(rendered[key])) set[key] = rendered[key];
	}
	return { set, unset };
}

/** The props of a bound element with its overlay on top. */
export function applyElementOverlay<T extends Readonly<Record<string, unknown>>>(props: T, overlay: ElementOverlay): T {
	const next: Record<string, unknown> = { ...props, ...overlay.set };
	for (const key of overlay.unset) delete next[key];
	return next as T;
}

/** The reader of a render that has no runtime to ask: every derivation has no result. */
export const noDerived = (): undefined => undefined;

/**
 * The overlay without the disabled and required state the form holds for the element, which is what a live host keeps of
 * its first render, with that state beside it as `printed`.
 *
 * @remarks
 * Kept in the overlay, the state of the first render would disable the element again after the constraint that disabled
 * it cleared, or keep it required. The host composes the state of each render instead ({@link withFormState}).
 */
export function withoutFormState(
	{ set, unset }: ElementOverlay,
	{ shouldDisable, isRequired }: FormState,
): ElementOverlay {
	const kept = { ...set };
	if (shouldDisable && !kept.ownDisabled) delete kept.disabled;
	if (isRequired) delete kept.required;
	return { set: kept, unset, printed: { disabled: shouldDisable, required: isRequired } };
}

/** The props of a bound element with the disabled and required state the form gives it on top of their own. */
export function withFormState<T extends Readonly<Record<string, unknown>>>(
	props: T,
	{ shouldDisable, isRequired }: FormState,
): T {
	return {
		...props,
		disabled: props.disabled === true || shouldDisable,
		required: isRenderedRequired(props) || isRequired,
	};
}
