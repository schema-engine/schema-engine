import { isPathExcluded } from '../engine/value-validation.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import type { DependencyIndex } from '../schemas/validation/dependencies.js';
import { readAt, type State } from './container-state.js';
import { selfAt } from './state-tree.js';
import { changedPaths, isStructural, isWithin } from './value-tree.js';

/** What a recorded check covered, between the state it started from and the state its rules answered in. */
export interface CheckedScope {
	readonly start: State;
	readonly end: State;
	/** What the rules read, for the rows of `start`. */
	readonly index: DependencyIndex;
	/** What was asked for; `undefined` is the whole form. */
	readonly names: readonly string[] | undefined;
	/** Whether the check covers a path of `start`. */
	readonly inScope: (path: string) => boolean;
	/** Where a path of `start` is in `end`, found by the ids of its rows, or `undefined` when its row is gone. */
	readonly now: (path: string) => string | undefined;
	/** Whether a later check, or another list of options, took over the field at `path` in `start` and at `current` in `end`. */
	readonly replaced: (path: string, current: string) => boolean;
}

/** A path of the state a check started from, and where it is now. */
export interface DecidedPath {
	readonly path: string;
	readonly current: string | undefined;
}

/** Compares what a check read when it started with what the form holds once its rules have answered. */
export function freshnessOf({ start, end, index, names, inScope, now, replaced }: CheckedScope) {
	const differs = (was: string, is: string): boolean => !Object.is(readAt(start.values, was), readAt(end.values, is));
	const lostContainer = (path: string): boolean =>
		path
			.split('.')
			.slice(0, -1)
			.some((_, depth, segments) => {
				const above = segments.slice(0, depth + 1).join('.');
				const current = now(above);
				return (
					current === undefined ||
					(isStructural(readAt(start.values, above)) && !isStructural(readAt(end.values, current)))
				);
			});
	const overlapsScope = (path: string): boolean =>
		!names || names.some((name) => isWithin(path, name) || isWithin(name, path));
	/**
	 * Whether the result for a path no longer holds: its row is gone, its field was taken over, or its value, its native
	 * fact or a value its rules read changed.
	 */
	const stale = ({ path, current }: DecidedPath): boolean =>
		current === undefined ||
		replaced(path, current) ||
		lostContainer(path) ||
		differs(path, current) ||
		index
			.referencesOf(path)
			.some((reference) => differs(resolveFieldRef(reference, path), resolveFieldRef(reference, current))) ||
		selfAt(start.native, path) !== selfAt(end.native, current);

	return {
		stale,
		/**
		 * Whether what the check covered as a whole changed: a path it was asked about, a value a rule of one reads,
		 * what takes part, or the result of one of the paths it `decided`.
		 */
		overtaken: (decided: readonly DecidedPath[]): boolean =>
			(start.excluded !== end.excluded && (!names || [...start.excluded, ...end.excluded].some(overlapsScope))) ||
			changedPaths(start.values, end.values).some(overlapsScope) ||
			index.watched.some((watched) => differs(watched, watched) && index.dependentsOf(watched).some(inScope)) ||
			decided.some(
				(one) => (one.current === undefined || !isPathExcluded(end.excluded, one.current)) && stale(one),
			),
	};
}
