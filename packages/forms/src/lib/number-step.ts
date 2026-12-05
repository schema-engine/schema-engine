/**
 * Whether `value` lies a whole number of `step`s from `base`: the one step check of the value schemas and the `step`
 * rule.
 *
 * @remarks
 * A decimal step has no exact binary value, so in floating point 0.3 is not quite three steps of 0.1. `value` passes
 * when it is within two units in the last place of the largest of `value`, `base` and `step` from the nearest grid
 * point: the rounding of decimal inputs, and nothing more (a sweep of 1.2 million decimal grid points found no
 * refusal, and one unit refused some).
 *
 * ponytail: the tolerance grows with the value, so from about 2^51 (2.3e15) a whole step of 1 is inside it and a step
 * that small is no longer checked; checking past that needs decimal arithmetic on the authored text.
 */
export function isOnStep(value: number, step: number, base: number): boolean {
	const nearest = base + Math.round((value - base) / step) * step;
	return Math.abs(value - nearest) <= 2 * Number.EPSILON * Math.max(Math.abs(value), Math.abs(base), step);
}

/**
 * Where the step grid of a numeric field starts, as a native number input starts it: at `min`, else at a numeric
 * default (the input's `value` attribute), else at 0.
 */
export function stepBase({ min, defaultValue }: { min?: unknown; defaultValue?: unknown }): number {
	if (typeof min === 'number') return min;
	return typeof defaultValue === 'number' ? defaultValue : 0;
}
