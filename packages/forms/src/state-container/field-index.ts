import { collectStepFieldPaths, type ValidationElementTree } from '../engine/value-validation.js';
import { buildDependencyIndex, type DependencyIndex } from '../schemas/validation/dependencies.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import type { State } from './container-state.js';
import { toPlain, type NullMap } from './value-tree.js';

/**
 * The paths some field of `elements` expands to for given values, with every path above them.
 *
 * @remarks The rows are the live ones, so a path below a row that is gone is not declared, and neither is a name no field has.
 */
export function createDeclaredPaths(elements: ValidationElementTree): (values: NullMap) => ReadonlySet<string> {
	const declaredFor = new WeakMap<NullMap, ReadonlySet<string>>();
	return (values) => {
		const known = declaredFor.get(values);
		if (known) return known;
		const declared = new Set<string>();
		for (const path of collectStepFieldPaths({ elements }, toPlain(values) as Record<string, unknown>)) {
			const segments = path.split('.');
			for (let depth = 1; depth <= segments.length; depth += 1) declared.add(segments.slice(0, depth).join('.'));
		}
		declaredFor.set(values, declared);
		return declared;
	};
}

/**
 * The dependency index of `elements` for the rows of a state, whose ids `rowIds` lists by array.
 *
 * @remarks
 * The index depends on the elements, which never change, and on how many rows each array has, so it
 * is rebuilt only when that row count signature changes. Writing a value, moving rows or adopting
 * ids leaves it as it was; the signature is not even computed while the row ids are the same tree.
 */
export function createDependencyIndexCache(
	elements: ValidationElementTree,
	registry: ValidationRegistry,
	rowIds: (state: State) => Readonly<Record<string, readonly string[]>>,
): (state: State) => DependencyIndex {
	let cached: { ids: State['ids']; shape: string; index: DependencyIndex } | undefined;
	return (state) => {
		if (cached && cached.ids === state.ids) return cached.index;
		const lengths = rowIds(state);
		const shape = Object.keys(lengths)
			.map((path) => `${path}:${lengths[path].length}`)
			.toSorted()
			.join('|');
		if (cached?.shape === shape) {
			cached = { ...cached, ids: state.ids };
			return cached.index;
		}
		const index = buildDependencyIndex(elements, toPlain(state.values) as Record<string, unknown>, registry);
		cached = { ids: state.ids, shape, index };
		return index;
	};
}
