/** The tag of the host that renders an element with a prop bound to a derivation. */
export const BOUND_ELEMENT_TAG = 'se-bound';

/**
 * What a renderer adds to an element's authored props when it renders it: a rendered name, id and row identity, the
 * state a constraint or a container gave it, and the start value of its field.
 *
 * @remarks `unset` names the keys the renderer removed, which JSON cannot carry as `undefined`.
 */
export interface BoundOverlay {
	readonly set: Readonly<Record<string, unknown>>;
	readonly unset: readonly string[];
}

/** Whether `JSON.stringify` and `JSON.parse` give `value` back as it is: plain data of strings, numbers and booleans. */
const isJsonValue = (value: unknown): boolean =>
	value === null ||
	['string', 'number', 'boolean'].includes(typeof value) ||
	(typeof value === 'object' &&
		[Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(value)) &&
		Object.values(value).every(isJsonValue));

/**
 * The keys of `rendered` that differ from `authored`, as an overlay for the host of a bound element to apply to the props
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
): BoundOverlay {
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
export function applyBoundOverlay<T extends Readonly<Record<string, unknown>>>(props: T, overlay: BoundOverlay): T {
	const next: Record<string, unknown> = { ...props, ...overlay.set };
	for (const key of overlay.unset) delete next[key];
	return next as T;
}

/** The reader of a render that has no runtime to ask: every derivation has no result. */
export const noDerived = (): undefined => undefined;
