import { fieldElementPathsFor } from '../engine/value-validation.js';
import { holdsOwnValue } from '../lib/normalized-form-config.js';
import type { ElementRegistry } from '../registries/index.js';
import { bindProps, type BoundRender } from './bound-props.js';
import { boundIds, type BoundReaderSteps } from './bound-readers.js';
import { isDerivedReference } from './reference.js';
import type { DerivedResult } from './types.js';

const held = new WeakMap<BoundRender, Readonly<Record<string, unknown>>>();

/**
 * The keys an element binds to a derivation, as the value declaration of the element reads them.
 *
 * @param registration - The element's registration
 * @param config - The normalized element, which holds `{ $from, path? }` at each bound key
 * @param read - Reads a derivation's result by id, as `FormRuntime.getDerived` does
 * @returns The resolved keys, or `undefined` for an element that binds none
 *
 * @remarks
 * A key is what the destination made of its result, where that has a value: the answer, or the last good one while the result
 * is `pending` or failed. A result that is `idle`, or failed with no value, gives what the key's schema makes of an absent
 * one, which refuses every option for `options`. A result that is `pending` with no value gives `undefined`, since what
 * the answer will be cannot be known: the declaration then checks the type of a value only. The same object comes back
 * while no result the element reads has changed.
 */
export function boundValueProps(
	registration: Parameters<typeof bindProps>[0],
	config: Readonly<Record<string, unknown>>,
	read: (id: string) => DerivedResult | undefined,
): Readonly<Record<string, unknown>> | undefined {
	const keys = (registration.bindable ?? []).filter((key) => isDerivedReference(config[key]));
	if (keys.length === 0) return undefined;
	const render = bindProps(registration, config, read);
	let props = held.get(render);
	if (props === undefined) {
		props = Object.freeze(
			Object.fromEntries(
				keys.map((key) => {
					const result = render.derived[key];
					const unknown = result?.status === 'pending' && result.value === undefined;
					return [key, unknown ? undefined : render[key]];
				}),
			),
		);
		held.set(render, props);
	}
	return props;
}

/** A field whose value declaration reads keys bound to derivations: its element, its rendered path and the derivations it reads. */
export interface BoundField {
	readonly element: object;
	readonly path: string;
	readonly ids: readonly string[];
}

/**
 * The fields of the steps that hold a value of their own and bind a key to a derivation, at the paths the form's values have now.
 *
 * @remarks Whether a field takes part is for the caller to say, as it is for {@link boundReaderPaths}. A bound element that holds no value, such as a chart, is no field: nothing is checked against what it reads.
 */
export function boundFields(
	steps: BoundReaderSteps,
	values: Record<string, unknown>,
	registry: Pick<ElementRegistry, 'get'>,
): BoundField[] {
	return steps.flatMap((step) =>
		fieldElementPathsFor(step.elements as never, values, true).flatMap(({ element, fieldPath }) => {
			const ids = holdsOwnValue(element) ? boundIds(element, registry) : [];
			return ids.length > 0 ? [{ element, path: fieldPath, ids }] : [];
		}),
	);
}
