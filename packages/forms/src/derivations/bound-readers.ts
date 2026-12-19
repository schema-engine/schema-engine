import { fieldElementPathsFor } from '../engine/value-validation.js';
import { boundDefaultOf } from '../lib/bound-default.js';
import { getElementChildren } from '../lib/element-children.js';
import { getElementId, getElementName } from '../lib/field-scope.js';
import type { ElementRegistry } from '../registries/index.js';
import { isDerivedReference } from './reference.js';

/** The steps of a form, as far as the elements in them go. */
export type BoundReaderSteps = readonly { readonly elements: readonly object[] }[];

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
 * Whether a path takes part is the container's to say ({@link foldFieldParticipation}), so a bound element that is hidden,
 * is inside a hidden container or is in a skipped step reads nothing. A bound element has a name or an id, which
 * `validateForm` requires. One below a container with neither has no path, so nothing can hide it: it reads at the form
 * itself, `''`.
 */
export function boundReaderPaths(
	steps: BoundReaderSteps,
	values: Record<string, unknown>,
	registry: Pick<ElementRegistry, 'get'>,
): ReadonlyMap<string, readonly string[]> {
	const readers = new Map<string, string[]>();
	const reads = (element: object, path: string): void => {
		for (const id of readIds(element, registry)) readers.set(id, [...(readers.get(id) ?? []), path]);
	};
	const unplaced = (elements: readonly object[], below: boolean): void => {
		for (const element of elements) {
			if (below) reads(element, '');
			const children = getElementChildren(element) as readonly object[] | undefined;
			if (children) unplaced(children, below || !(getElementName(element) ?? getElementId(element)));
		}
	};
	for (const step of steps) {
		for (const { element, fieldPath } of fieldElementPathsFor(step.elements as never, values, true)) {
			reads(element, fieldPath);
		}
		unplaced(step.elements, false);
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
