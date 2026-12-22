import { isPathExcluded, type Participation } from '../engine/value-validation.js';
import type { State } from './container-state.js';
import { sameIssues, type Issues } from './issues.js';
import { publicPath } from './row-paths.js';
import { flatIds, type IdTree } from './row-ids.js';
import { entries, type Tree } from './state-tree.js';
import type { FormStateError, FormStateIssue, FormStateSnapshot } from './types.js';
import { createMap, stabilize, toPlain, toPlainMap, type NullMap } from './value-tree.js';

/** The error a list of issues makes, reusing `previous` when nothing in it changed. */
function errorOf(issues: Issues, previous: FormStateError | undefined): FormStateError {
	if (previous && sameIssues(previous.all, issues)) return previous;
	return Object.freeze({ ...issues[0], all: Object.freeze([...issues]) });
}

/** The errors of each path in `found`, reusing the objects of `previous` while their issues are unchanged. */
function shapeErrors(
	found: NullMap<FormStateIssue[]>,
	previous: NullMap<FormStateError> | undefined,
): NullMap<FormStateError> {
	const merged = createMap<FormStateError>();
	for (const [path, issues] of Object.entries(found)) merged[path] = errorOf(issues, previous?.[path]);
	return stabilize(previous ?? createMap<FormStateError>(), merged);
}

/** The marks that belong to paths taking part. */
function withoutExcluded(flat: NullMap<true>, excluded: readonly string[]): NullMap<true> {
	if (excluded.length === 0) return flat;
	const kept = createMap<true>();
	for (const path of Object.keys(flat)) if (!isPathExcluded(excluded, path)) kept[path] = true;
	return stabilize(flat, kept);
}

interface Derived {
	readonly validation: State['validation'];
	readonly server: State['server'];
	readonly excluded: readonly string[];
	readonly errors: NullMap<FormStateError>;
	readonly warnings: NullMap<FormStateError>;
}

/** Reads a state as what a subscriber sees of it, keeping every part that did not change the same object. */
export interface SnapshotView {
	readonly snapshot: (state: State) => FormStateSnapshot;
	/** The errors of each path, as the snapshot holds them. */
	readonly errors: (state: State) => Readonly<Record<string, FormStateError>>;
	/** The row ids of each array, by path. */
	readonly rowIds: (state: State) => Readonly<Record<string, readonly string[]>>;
}

export function createSnapshotView(): SnapshotView {
	let derivedFor: Derived | undefined;

	/**
	 * The error and the warning of each path.
	 *
	 * @remarks
	 * An error lists what the server said, then what the container's validation recorded (the rules in
	 * authored order, then the native fact), the first shown. A path that takes no part has none of them.
	 * Server errors are left out here, not deleted, so a path that takes part again finds them as they were;
	 * the container clears what the checks recorded for a path the moment it is excluded, since a path that
	 * returns is re-validated and its old findings described a value it may no longer have.
	 */
	function derive(current: State): Derived {
		if (
			derivedFor &&
			derivedFor.validation === current.validation &&
			derivedFor.server === current.server &&
			derivedFor.excluded === current.excluded
		) {
			return derivedFor;
		}
		const takesPart = ([path]: readonly [string, unknown]) => !isPathExcluded(current.excluded, path);
		const errors = createMap<FormStateIssue[]>();
		for (const [path, entry] of entries(current.server).filter(takesPart)) {
			(errors[publicPath(path)] ??= []).push(...entry.issues);
		}
		const warnings = createMap<FormStateIssue[]>();
		const before = derivedFor;
		for (const [path, finding] of entries(current.validation).filter(takesPart)) {
			const where = publicPath(path);
			if (finding.errors.length > 0) (errors[where] ??= []).push(...finding.errors);
			if (finding.warnings.length > 0) warnings[where] = [...finding.warnings];
		}
		derivedFor = {
			validation: current.validation,
			server: current.server,
			excluded: current.excluded,
			errors: shapeErrors(errors, before?.errors),
			warnings: shapeErrors(warnings, before?.warnings),
		};
		return derivedFor;
	}

	const marksFor = new Map<string, { tree: Tree<true>; excluded: readonly string[]; flat: NullMap<true> }>();
	function marks(kind: string, tree: Tree<true>, excluded: readonly string[] = []): NullMap<true> {
		const known = marksFor.get(kind);
		if (known && known.tree === tree && known.excluded === excluded) return known.flat;
		const merged = createMap<true>();
		for (const [path] of entries(tree)) merged[publicPath(path)] = true;
		const flat = stabilize(known?.flat ?? createMap<true>(), withoutExcluded(merged, excluded));
		marksFor.set(kind, { tree, excluded, flat });
		return flat;
	}

	let flatIdsFor: { ids: IdTree | undefined; flat: NullMap<readonly string[]> } | undefined;
	function flatRowIds(current: State): NullMap<readonly string[]> {
		if (flatIdsFor && flatIdsFor.ids === current.ids) return flatIdsFor.flat;
		const flat = stabilize(flatIdsFor?.flat ?? createMap<readonly string[]>(), flatIds(current.ids));
		flatIdsFor = { ids: current.ids, flat };
		return flat;
	}

	let publicFor: { readonly from: Participation; readonly view: FormStateSnapshot['participation'] } | undefined;
	function publicParticipation(from: Participation): FormStateSnapshot['participation'] {
		if (publicFor?.from === from) return publicFor.view;
		const view = Object.freeze({ skippedSteps: from.skippedSteps, fields: from.fields });
		const reused =
			publicFor && publicFor.view.skippedSteps === view.skippedSteps && publicFor.view.fields === view.fields
				? publicFor.view
				: view;
		publicFor = { from, view: reused };
		return reused;
	}

	return {
		snapshot(current) {
			const derived = derive(current);
			return Object.freeze({
				values: toPlain(current.values) as FormStateSnapshot['values'],
				errors: toPlainMap(derived.errors),
				warnings: toPlainMap(derived.warnings),
				touched: toPlainMap(marks('touched', current.touched)),
				dirty: toPlainMap(marks('dirty', current.dirty)),
				rowIds: toPlainMap(flatRowIds(current)),
				validating: toPlainMap(marks('validating', current.validating, current.excluded)),
				isValid: Object.keys(derived.errors).length === 0,
				generation: current.generation,
				participation: publicParticipation(current.participation),
				...(current.owned && { owned: current.owned }),
			});
		},
		errors: (state) => derive(state).errors,
		rowIds: flatRowIds,
	};
}
