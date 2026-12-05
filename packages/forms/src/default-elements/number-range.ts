import * as z from 'zod/mini';

/** What a numeric field declares of the values it takes. */
interface NumberRange {
	readonly min?: number;
	readonly max?: number;
	readonly step?: number;
	/** Where the step grid starts when there is no `min`: a native input takes it from its `value` attribute. */
	readonly base?: number;
}

/**
 * Whether `value` lies a whole number of `step`s from `base`.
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
function isOnStep(value: number, step: number, base: number): boolean {
	const nearest = base + Math.round((value - base) / step) * step;
	return Math.abs(value - nearest) <= 2 * Number.EPSILON * Math.max(Math.abs(value), Math.abs(base), step);
}

/**
 * A number within `min` and `max` that lies on the `step` grid, as a native `<input type="number">` or range input
 * holds it: the grid starts at `min`, else at `base`, else at 0.
 *
 * @remarks
 * The value schema of every numeric element, so the server refuses what the browser reports as `rangeUnderflow`,
 * `rangeOverflow` or `stepMismatch`. A bound or step left out is not checked. The step check is a refinement, which the
 * JSON Schema export does not write.
 */
export const numberInRange = ({ min, max, step, base }: NumberRange) =>
	z
		.number()
		.check(
			...(min === undefined ? [] : [z.gte(min)]),
			...(max === undefined ? [] : [z.lte(max)]),
			...(step === undefined
				? []
				: [
						z.refine<number>(
							(value) => isOnStep(value, step, min ?? base ?? 0),
							`Must be a whole number of steps of ${step}`,
						),
					]),
		);
