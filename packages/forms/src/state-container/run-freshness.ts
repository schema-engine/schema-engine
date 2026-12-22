import { isPathExcluded } from '../engine/value-validation.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import type { DependencyIndex } from '../schemas/validation/dependencies.js';
import { readAt, type State } from './container-state.js';
import { anchorOf, resolveAnchor } from './row-ids.js';
import { selfAt } from './state-tree.js';
import type { RunTracker, ValidationRun } from './stale-results.js';
import { changedPaths, isStructural, isWithin } from './value-tree.js';

/** What a recorded check knows of itself, to tell which of its results still hold. */
export interface FinishedRun {
	/** The state the check started from, which no command has mutated since. */
	readonly start: State;
	readonly startIndex: DependencyIndex;
	readonly run: ValidationRun;
	readonly tracker: RunTracker;
	/** What was asked for; `undefined` is the whole form. */
	readonly names: readonly string[] | undefined;
	/** Whether the list the check judged a field by is not the one the field has now, at `current`. */
	listMoved(path: string, current: string): boolean;
	/** The state now. */
	state(): State;
}

/**
 * Compares what a check read when it started with what the form holds now.
 *
 * @remarks
 * Paths are those the check started with. `now` finds one again through the ids of the rows it ran through, so a
 * result for a row that moved lands on that row. A result is stale for a path when its row is gone, its value or
 * native fact changed, a value a rule of the path reads changed, the list it was judged by was replaced, or a check
 * that started later asked for it.
 */
export function freshnessOf({ start, startIndex, run, tracker, names, listMoved, state }: FinishedRun) {
	const now = (path: string): string | undefined => resolveAnchor(anchorOf(start.ids, path), state().ids);
	const movedSince = (path: string): boolean => {
		const current = now(path);
		return current === undefined || !Object.is(readAt(state().values, current), readAt(start.values, path));
	};
	const factMoved = (path: string, current: string): boolean =>
		selfAt(start.native, path) !== selfAt(state().native, current);
	const dependencyChanged = (path: string): boolean =>
		startIndex.referencesOf(path).some((reference) => {
			const current = now(path);
			if (current === undefined) return true;
			return !Object.is(
				readAt(state().values, resolveFieldRef(reference, current)),
				readAt(start.values, resolveFieldRef(reference, path)),
			);
		});
	const lostContainer = (path: string): boolean =>
		path
			.split('.')
			.slice(0, -1)
			.some((_, depth, segments) => {
				const above = segments.slice(0, depth + 1).join('.');
				const current = now(above);
				return (
					current === undefined ||
					(isStructural(readAt(start.values, above)) && !isStructural(readAt(state().values, current)))
				);
			});
	const stale = (path: string, current: string | undefined): boolean =>
		current === undefined ||
		listMoved(path, current) ||
		lostContainer(path) ||
		movedSince(path) ||
		tracker.superseded(run, current, (anchor) => resolveAnchor(anchor, state().ids)) ||
		dependencyChanged(path) ||
		factMoved(path, current);
	const exclusionChanged = (): boolean =>
		start.exclusionVersion !== state().exclusionVersion &&
		(!names ||
			[...start.excluded, ...state().excluded].some((path) =>
				names.some((name) => isWithin(path, name) || isWithin(name, path)),
			));
	const valuesChanged = (inScope: (path: string) => boolean): boolean =>
		changedPaths(start.values, state().values).some(
			(changed) => !names || names.some((name) => isWithin(changed, name) || isWithin(name, changed)),
		) ||
		startIndex.watched.some(
			(watched) =>
				!Object.is(readAt(state().values, watched), readAt(start.values, watched)) &&
				startIndex.dependentsOf(watched).some(inScope),
		);

	return {
		now,
		stale,
		/**
		 * Whether what the check covered as a whole changed: a path it was asked about, a value a rule of one reads,
		 * what takes part, or the result of one of the paths it `decided`.
		 */
		overtaken(
			decided: ReadonlyArray<{ readonly path: string; readonly current: string | undefined }>,
			inScope: (path: string) => boolean,
		): boolean {
			return (
				exclusionChanged() ||
				valuesChanged(inScope) ||
				decided.some(
					({ path, current }) =>
						(current === undefined || !isPathExcluded(state().excluded, current)) && stale(path, current),
				)
			);
		},
	};
}
