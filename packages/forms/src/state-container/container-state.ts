import type { Participation } from '../engine/value-validation.js';
import { getValueAtPath } from '../lib/path-values.js';
import type { Issues } from './issues.js';
import type { IdTree } from './row-ids.js';
import type { IsArrayAt, Tree } from './state-tree.js';
import type { NativeValidity } from './types.js';
import type { NullMap } from './value-tree.js';

/**
 * What the container's own validation recorded for one path.
 *
 * @remarks Nothing is stored for a path that has no errors or warnings.
 */
export interface Finding {
	readonly errors: Issues;
	readonly warnings: Issues;
}

/** What a rule of a path read when a server error was applied, so an edit of it clears the error. */
export interface Dependency {
	readonly reference: string;
	readonly value: unknown;
}

/** A server error: its issues, and the values its path's rules read when it was applied. */
export interface ServerEntry {
	readonly issues: Issues;
	readonly dependencies: readonly Dependency[];
}

/** A native fact and the value it describes; it is dropped once the value at its path is another. */
export interface NativeFact {
	readonly validity: NativeValidity;
	readonly value: unknown;
}

/**
 * Everything the container holds. Replaced as a whole by every command; no part is mutated.
 *
 * @remarks
 * Field state is held in the shape of the values (see `state-tree.ts`), so a row's state is the row's
 * element of each array and moves with it. `validation` is what the container's own checks recorded,
 * `server` what a host set, `native` what the controls reported with their input. `failed` marks the
 * paths whose check failed and `validated` those a recorded check decided, `''` for the whole form.
 * `validating` marks the paths a check is running for. `excluded` lists the paths that take no part.
 */
export interface State {
	readonly values: NullMap;
	readonly defaults: NullMap;
	readonly validation: Tree<Finding>;
	readonly server: Tree<ServerEntry>;
	readonly native: Tree<NativeFact>;
	readonly touched: Tree<true>;
	readonly failed: Tree<true>;
	readonly validated: Tree<true>;
	readonly validating: Tree<true>;
	readonly dirty: Tree<true>;
	readonly ids: IdTree | undefined;
	readonly excluded: readonly string[];
	/** What the constraints say, in order, as `resolveParticipation` resolved it; the same object while it is unchanged. */
	readonly participation: Participation;
	readonly exclusionVersion: number;
	/** Resets so far. */
	readonly generation: number;
	/** The paths of the fields a write from outside has taken over from their bound defaults. */
	readonly owned: readonly string[] | undefined;
}

export const readAt = (root: NullMap, path: string): unknown => getValueAtPath(root, path);

/** Whether the value of `values` at a path is an array, which decides how its field state is shaped. */
export const arrayIn =
	(values: NullMap): IsArrayAt =>
	(path) =>
		Array.isArray(readAt(values, path));
