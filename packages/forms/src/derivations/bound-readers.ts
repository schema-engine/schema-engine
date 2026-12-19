import { fieldElementPathsFor } from '../engine/value-validation.js';
import { boundDefaultOf } from '../lib/bound-default.js';
import { getElementChildren } from '../lib/element-children.js';
import { getElementId, getElementName } from '../lib/field-scope.js';
import { getElementContainerKind } from '../lib/normalized-form-config.js';
import { getValueAtPath } from '../lib/path-values.js';
import type { ElementRegistry } from '../registries/index.js';
import { isDerivedReference } from './reference.js';

/** The steps of a form, as far as the elements in them go. */
export type BoundReaderSteps = readonly { readonly id?: string; readonly elements: readonly object[] }[];

/** The derivations an element binds a prop to, by the keys its registration lists as `bindable`. */
export function boundIds(element: object, registry: Pick<ElementRegistry, 'get'>): string[] {
	const config = element as Readonly<Record<string, unknown>>;
	const keys = typeof config.$type === 'string' ? (registry.get(config.$type)?.bindable ?? []) : [];
	return keys.flatMap((key) => {
		const reference = config[key];
		return isDerivedReference(reference) ? [reference.$from] : [];
	});
}

/** The derivations an element reads: what its bound keys name, and what its default is bound to. */
const readIds = (element: object, registry: Pick<ElementRegistry, 'get'>): string[] => {
	const reference = boundDefaultOf(element);
	const ids = boundIds(element, registry);
	return reference ? [...ids, reference.$from] : ids;
};

/**
 * The paths at which the elements of a form read each derivation, as the form's values have them now.
 *
 * @returns The participation path of each element that binds the derivation, by its id. An element inside the rows of an
 * array has one path for each row, so a row that is removed no longer reads, and an array with no rows has none.
 *
 * @remarks
 * A step in `skippedSteps` holds nothing that reads. Whether a path takes part is otherwise the container's to say
 * ({@link foldFieldParticipation}), so a bound element that is hidden or inside a hidden container reads nothing. A
 * bound element has a name or an id, which `validateForm` requires. One below a container with neither has no path of
 * its own: it reads at the paths of what is around that container, a row for each row of a list, and at the form itself,
 * `''`, when nothing is.
 */
export function boundReaderPaths(
	steps: BoundReaderSteps,
	values: Record<string, unknown>,
	registry: Pick<ElementRegistry, 'get'>,
	skippedSteps: readonly string[],
): ReadonlyMap<string, readonly string[]> {
	const readers = new Map<string, string[]>();
	const reads = (element: object, path: string): void => {
		for (const id of readIds(element, registry)) readers.set(id, [...(readers.get(id) ?? []), path]);
	};
	for (const step of steps) {
		if (step.id !== undefined && skippedSteps.includes(step.id)) continue;
		const placed = new Map<object, string[]>();
		for (const { element, fieldPath } of fieldElementPathsFor(step.elements as never, values, true)) {
			reads(element, fieldPath);
			placed.set(element, [...(placed.get(element) ?? []), fieldPath]);
		}
		/** The paths that what `container` holds is around: its own, or for a list those of its rows. */
		const inside = (container: object): string[] => {
			const paths = placed.get(container) ?? [];
			if (getElementContainerKind(container) !== 'array') return paths;
			return paths.flatMap((path) => {
				const rows = getValueAtPath(values, path);
				return Array.isArray(rows) ? rows.map((_, row) => `${path}.${row}`) : [];
			});
		};
		const unplaced = (elements: readonly object[], around: readonly string[], below: boolean): void => {
			for (const element of elements) {
				if (below) for (const path of around) reads(element, path);
				const children = getElementChildren(element) as readonly object[] | undefined;
				if (!children) continue;
				const named = Boolean(getElementName(element) ?? getElementId(element));
				unplaced(children, !below && named ? inside(element) : around, below || !named);
			}
		};
		unplaced(step.elements, [''], false);
	}
	return readers;
}

/** The derivations that some element of the steps binds a prop or its default to, whether or not it takes part. */
export function boundIdsOf(steps: BoundReaderSteps, registry: Pick<ElementRegistry, 'get'>): ReadonlySet<string> {
	const ids = new Set<string>();
	const walk = (elements: readonly object[]): void => {
		for (const element of elements) {
			for (const id of readIds(element, registry)) ids.add(id);
			const children = getElementChildren(element);
			if (children) walk(children as readonly object[]);
		}
	};
	for (const step of steps) walk(step.elements);
	return ids;
}
