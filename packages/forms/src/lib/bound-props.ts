import type { BoundRender } from '../derivations/bound-props.js';
import { supportOf } from '../derivations/support.js';
import type { DerivedResult } from '../derivations/types.js';
import type { DerivationRegistry, ElementRegistry } from '../registries/index.js';
import type { BoundProps } from '../types/bound-props.js';
import { boundDefaultOf } from './bound-default.js';

const unbound = new WeakMap<object, BoundRender>();

/**
 * The props a renderer gives an element's `render`: for an element that declares `bindable`, the config with each bound key
 * replaced by what the key's schema makes of the derivation's result, and a `derived` map of the held result of each; any
 * other element's config, untouched.
 *
 * @param engine - The engine the form was normalized by, for the element's registration and the derivations
 * @param config - A normalized element, which holds `{ $from, path? }` at a bound key
 * @param read - Reads a derivation's result by id, as `FormRuntime.getDerived` does
 *
 * @remarks
 * A field whose `defaultValue` reads a derivation has no such prop, since the form holds the default as the field's value;
 * `derived.defaultValue` is the result as the field took it.
 *
 * A key the document wrote as a literal is left as it is and has no entry in `derived`, so an element written for literals
 * needs no change. The same object comes back while no result the element reads has changed, so a renderer can hand it to
 * a store snapshot, and call it again after the form's values or a result changed to re-render.
 *
 * Until a result has a value the prop is what the key's schema makes of an absent one. A result whose `path` names no member,
 * or whose value the key's schema refuses, is `error` for this element only.
 */
export function resolveBoundProps<TConfig extends Readonly<Record<string, unknown>>>(
	engine: { readonly elements: ElementRegistry; readonly derivations?: DerivationRegistry },
	config: TConfig,
	read: (id: string) => DerivedResult | undefined,
): TConfig | (TConfig & BoundProps<string>) {
	const registration = engine.elements.get(String(config.$type));
	if (!registration || (!registration.bindable?.length && !boundDefaultOf(config))) return config;
	const bound = supportOf(engine.derivations)?.bindProps(registration, config, read);
	if (bound) return bound as TConfig & BoundProps<string>;
	const held = unbound.get(config) ?? { ...config, derived: {} };
	unbound.set(config, held);
	return held as TConfig & BoundProps<string>;
}
