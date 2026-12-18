import { RegistryError } from '@schema-engine/registry';
import { ELEMENT_CHILDREN_KEY } from './element-children.js';
import { zodObjectOf } from './zod-object-shape.js';

/** The keys of an element that a document never binds: the engine owns them, and `render` holds the held results at `derived`. */
const RESERVED_KEYS: readonly string[] = ['$type', 'appearance', ELEMENT_CHILDREN_KEY, 'derived'];

/**
 * Rejects a `bindable` key that cannot be bound: one the engine owns, one the schema does not declare, and one the schema
 * requires, since a bound prop is what the schema makes of an absent value until the derivation has a result.
 *
 * @throws {RegistryError} Code `'invalid-bindable'`, with the registration's `kind`, `$type` and the `key`
 *
 * @remarks
 * Only an object Zod schema (or one piped from an object) says which keys it declares and which it requires, so the keys of any other schema are not
 * checked here: `defineStatic` and `defineInput` check them at compile time, whatever the library. `buildFormEngine` calls it for every registration, so a registration written by hand is checked too.
 */
export function assertBindable({
	$type,
	schema,
	bindable,
}: {
	readonly $type: string;
	readonly schema: unknown;
	readonly bindable?: readonly string[];
}): void {
	const shape = zodObjectOf(schema)?._zod.def.shape;
	for (const key of bindable ?? []) {
		const problem = RESERVED_KEYS.includes(key)
			? 'the engine owns it'
			: shape && !Object.hasOwn(shape, key)
				? 'its schema has no such key'
				: shape && !shape[key]?._zod.optin
					? 'its schema requires it'
					: undefined;
		if (problem) {
			throw new RegistryError('invalid-bindable', `Element '${$type}' cannot bind '${key}': ${problem}.`, {
				kind: 'Element',
				$type,
				key,
			});
		}
	}
}
