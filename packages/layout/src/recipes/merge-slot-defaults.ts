/**
 * @remarks
 * Duplicates the helper the forms package keeps for its own deep operations on purpose: this
 * package cannot import forms.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (typeof value !== 'object' || value === null) return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

/**
 * @remarks
 * Keys are copied as own data properties (`Object.fromEntries`), never by assignment, so an own `__proto__` key of a
 * parsed JSON config stays a key and never becomes the merged object's prototype.
 */
function mergeDeep(base: unknown, override: unknown): unknown {
	if (override === undefined) return base;
	if (!isPlainObject(base) || !isPlainObject(override)) return override;
	return Object.fromEntries([
		...Object.entries(base),
		...Object.entries(override).map(([key, value]) => [
			key,
			mergeDeep(Object.hasOwn(base, key) ? base[key] : undefined, value),
		]),
	]);
}

/**
 * Lays a view's slot config over the recipe's `slotDefaults`, deep for plain objects.
 *
 * @remarks
 * Runs before the view schema parses, so schema defaults fill only what neither the author
 * nor the recipe set. Arrays and other non-plain values replace the default whole. A key the author sets to `undefined` keeps the recipe default.
 */
export function mergeSlotDefaults(
	view: Record<string, unknown>,
	slotDefaults: Record<string, unknown> | undefined,
): Record<string, unknown> {
	if (!slotDefaults) return view;
	return Object.fromEntries([
		...Object.entries(view),
		...Object.entries(slotDefaults).map(([slot, defaults]) => [
			slot,
			mergeDeep(defaults, Object.hasOwn(view, slot) ? view[slot] : undefined),
		]),
	]);
}
