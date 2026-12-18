import { standardSchema, type StandardSchemaIssue } from '@schema-engine/registry';
import type { Debounce } from './types.js';

/** The largest delay a timer takes, in milliseconds; a longer one fires almost at once. */
const MAX_DELAY = 2_147_483_647;

const isDelay = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_DELAY;

/**
 * The Standard Schema of a {@link Debounce}: a delay in milliseconds, or `{ wait, maxWait }` with `maxWait` not below `wait`.
 *
 * @remarks
 * `@schema-engine/actions` owns what a debounce means, so a domain does not redefine it: it lets a trigger take `debounce`
 * by checking this schema in that trigger's options schema. It returns the value it received. A delay is a finite number
 * of at least zero and at most 2147483647 (what a timer takes: a longer delay would fire almost at once); `0` still
 * coalesces the runs of one tick into the newest.
 *
 * @remarks
 * The call is marked pure, so an app that never imports the schema does not bundle it. The package is built without
 * minifying, since minifying drops the mark from `dist`, where a bundler reads it.
 */
export const debounceSchema = /* @__PURE__ */ standardSchema<Debounce>((value) => {
	if (isDelay(value)) return { value };
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return {
			issues: [
				{
					message:
						'debounce must be a delay in milliseconds (0 to 2147483647), or an object with wait and maxWait.',
				},
			],
		};
	}
	const { wait, maxWait, ...rest } = value as Record<string, unknown>;
	const issues: StandardSchemaIssue[] = Object.keys(rest).map((key) => ({
		message: `Unknown debounce key '${key}'. Use wait and maxWait.`,
		path: [key],
	}));
	if (!isDelay(wait))
		issues.push({ message: 'wait must be a number of milliseconds, from 0 to 2147483647.', path: ['wait'] });
	if (maxWait !== undefined && !isDelay(maxWait)) {
		issues.push({ message: 'maxWait must be a number of milliseconds, from 0 to 2147483647.', path: ['maxWait'] });
	} else if (isDelay(wait) && isDelay(maxWait) && maxWait < wait) {
		issues.push({ message: 'maxWait must not be below wait.', path: ['maxWait'] });
	}
	if (issues.length > 0) return { issues };
	return { value: value as Debounce };
});

/**
 * How long to wait from `now` before a run that a change at `now` restarted the wait for, in milliseconds.
 *
 * @param firstAt - When the first change of the burst this one belongs to was made, as `Date.now()` read it.
 * @remarks
 * The `wait` for quiet, and no more than the time left until `maxWait` after `firstAt`, so a steady stream of changes still
 * ends. It is what a dispatcher waits before a debounced action, and what the engine of a form waits before an
 * asynchronous derivation.
 */
export function debounceDelay(debounce: Debounce, firstAt: number, now: number): number {
	const { wait, maxWait } = typeof debounce === 'number' ? { wait: debounce, maxWait: undefined } : debounce;
	return maxWait === undefined ? wait : Math.max(0, Math.min(wait, firstAt + maxWait - now));
}
