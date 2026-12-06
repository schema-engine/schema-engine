import * as z from 'zod/mini';
import { isOnStep } from '../lib/number-step.js';
import { valueHolds, type DerivedRule } from '../schemas/validation/utils.js';

/** What a numeric field declares of the values it takes. */
export interface NumberRange {
	readonly min?: number;
	readonly max?: number;
	readonly step?: number;
	/** Where the step grid starts (`stepBase`). */
	readonly base: number;
}

/**
 * A number within `min` and `max` that lies on the `step` grid from `base`, as a native `<input type="number">` or range
 * input holds it.
 *
 * @remarks
 * The value schema of every numeric element, so the server refuses what the browser reports as `rangeUnderflow`,
 * `rangeOverflow` or `stepMismatch`. It checks what the rules of {@link numberRangeRules} check, with the same step
 * predicate (`isOnStep`). A bound or step left out is not checked. The step check
 * is a refinement, which the JSON Schema export does not write.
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
							(value) => isOnStep(value, step, base),
							`Must be a whole number of steps of ${step}`,
						),
					]),
		);

/**
 * The `min`, `max` and `step` rules a numeric field derives from its range, which a typed value meets before any
 * submission, as the value schema ({@link numberInRange}) holds it at the submission.
 *
 * @remarks An authored `step` rule holds the derived one when every point of its grid is on the derived grid: its
 * step a whole number of the derived steps, at least one (a step near 0 is on the grid point 0, yet finer), and its
 * `base` (0 when absent) on the derived grid.
 */
export const numberRangeRules = ({ min, max, step, base }: NumberRange): DerivedRule[] => [
	...(min === undefined
		? []
		: [
				{
					rule: { $type: 'min', value: min },
					attribute: 'min',
					heldBy: (authored) => valueHolds(authored, (value) => value >= min),
				} satisfies DerivedRule,
			]),
	...(max === undefined
		? []
		: [
				{
					rule: { $type: 'max', value: max },
					attribute: 'max',
					heldBy: (authored) => valueHolds(authored, (value) => value <= max),
				} satisfies DerivedRule,
			]),
	...(step === undefined
		? []
		: [
				{
					rule: { $type: 'step', value: step, base },
					attribute: 'step',
					heldBy: (authored) =>
						valueHolds(authored, (value) => Math.round(value / step) >= 1 && isOnStep(value, step, 0)) &&
						isOnStep(typeof authored.base === 'number' ? authored.base : 0, step, base),
				} satisfies DerivedRule,
			]),
];
