import type { RowAnchor } from './row-ids.js';
import { isWithin } from './value-tree.js';

/** One recorded validation, as the tracker sees it. */
export interface ValidationRun {
	readonly seq: number;
	readonly epoch: number;
	/** What the run asked for, as anchors; `undefined` is the whole form. */
	readonly scope: readonly RowAnchor[] | undefined;
	readonly exact: boolean;
	/** A run whose signal aborted while it ran records nothing, so from then on it supersedes no other. */
	readonly signal: AbortSignal | undefined;
}

/**
 * Decides whether a recorded validation result is overtaken by something that is not a value change.
 *
 * @remarks
 * A result is superseded for a path when a validation that started later asked for that path, which is
 * "the latest requester wins", unless that one was given up, or when the form was reset after the run started. A run
 * that was given up has no result of its own, so a path is superseded for it while any other run still has it to check.
 * What a validation asked for is kept as row anchors, and resolved against the rows as they are when the question is
 * asked, so the answer follows rows that moved. Values, dependencies and rows are the container's to check.
 */
export interface RunTracker {
	readonly start: (scope: ValidationRun['scope'], exact: boolean, signal?: AbortSignal) => ValidationRun;
	readonly reset: () => void;
	/** How many resets there have been: a number a submission keeps to tell whether the form was reset after it began. */
	readonly epoch: () => number;
	/** Whether the form was reset after `run` started: everything the run found is then moot. */
	readonly outdated: (run: ValidationRun) => boolean;
	readonly finish: (run: ValidationRun) => void;
	/** `resolve` finds the path an anchor has now, or `undefined` when its rows are gone. */
	readonly superseded: (
		run: ValidationRun,
		path: string,
		resolve: (anchor: RowAnchor) => string | undefined,
	) => boolean;
}

export function createRunTracker(): RunTracker {
	let seq = 0;
	let epoch = 0;
	const pending = new Set<ValidationRun>();
	let requests: ValidationRun[] = [];

	const asks = (run: ValidationRun, path: string, resolve: (anchor: RowAnchor) => string | undefined): boolean =>
		!run.scope ||
		run.scope.some((anchor) => {
			const asked = resolve(anchor);
			return asked !== undefined && (run.exact ? asked === path : isWithin(path, asked));
		});
	const givenUp = (run: ValidationRun): boolean => pending.has(run) && run.signal?.aborted === true;

	return {
		start(scope, exact, signal) {
			const run = { seq: ++seq, epoch, scope, exact, signal };
			pending.add(run);
			requests.push(run);
			return run;
		},
		reset() {
			epoch += 1;
		},
		epoch: () => epoch,
		outdated: (run) => run.epoch !== epoch,
		finish(run) {
			if (givenUp(run)) requests = requests.filter((other) => other !== run);
			pending.delete(run);
			if (pending.size === 0) requests = [];
		},
		superseded(run, path, resolve) {
			if (run.epoch !== epoch) return true;
			const lost = givenUp(run);
			return requests.some(
				(other) =>
					!givenUp(other) &&
					(other.seq > run.seq || (lost && pending.has(other))) &&
					asks(other, path, resolve),
			);
		},
	};
}
