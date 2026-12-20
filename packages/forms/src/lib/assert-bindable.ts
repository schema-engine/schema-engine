import { RegistryError } from '@schema-engine/registry';
import { ELEMENT_CHILDREN_KEY } from './element-children.js';

/**
 * The keys of an element that no registration lists as `bindable`: the engine owns them, `render` holds the held results at
 * `derived`, and every field's `defaultValue` takes a reference without being listed.
 */
const RESERVED_KEYS: readonly string[] = ['$type', 'appearance', ELEMENT_CHILDREN_KEY, 'derived', 'defaultValue'];

/**
 * Rejects a `bindable` key the engine owns.
 *
 * @throws {RegistryError} Code `'invalid-bindable'`, with the registration's `kind`, `$type` and the `key`
 *
 * @remarks
 * A key the schema requires or does not declare is no error: it is just not bindable, so a registration that changes
 * the schema of a contract still builds (see `prepareElement`). `buildFormEngine` calls this for every registration,
 * with derivations registered or not.
 */
export function assertBindable({
	$type,
	bindable,
}: {
	readonly $type: string;
	readonly bindable?: readonly string[];
}): void {
	const key = bindable?.find((listed) => RESERVED_KEYS.includes(listed));
	if (key === undefined) return;
	throw new RegistryError('invalid-bindable', `Element '${$type}' cannot bind '${key}': the engine owns it.`, {
		kind: 'Element',
		$type,
		key,
	});
}
