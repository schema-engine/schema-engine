import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { DerivedResult } from '../derivations/types.js';
import type { BoundFallbackKeys } from './bound-fallback.js';

/** What a document writes at a bindable key instead of a literal: the result of a derivation, or a member of it. */
export interface DerivedReferenceInput {
	readonly $from: string;
	readonly path?: string;
}

/** The keys of an element that are never bindable: the engine owns them, or `derived` holds the held results there. */
type ReservedKey = '$type' | 'appearance' | 'elements' | 'derived';

type OptionalKeys<T> = { [K in keyof T & string]-?: {} extends Pick<T, K> ? K : never }[keyof T & string];

/**
 * The keys of a schema that a bound prop can take: the ones its authored shape may leave out, since a bound prop is what
 * the schema makes of an absent value until the derivation has a result, and the ones marked `BoundFallback`, which
 * read their fallback instead. An element binds those of its `bindable` keys that are among them.
 */
export type BindableKey<TSchema> = TSchema extends StandardSchemaV1
	? Exclude<OptionalKeys<StandardSchemaV1.InferInput<TSchema>> | (BoundFallbackKeys<TSchema> & string), ReservedKey>
	: string;

/**
 * What `render` receives besides the resolved props of an element that declares `bindable`: the held result of each bound
 * key, absent for a key the document wrote as a literal.
 *
 * @remarks `derived` is always an object for such an element, so a render reads `derived.data?.status` without a guard.
 */
export type BoundProps<TKey extends string> = [TKey] extends [never]
	? unknown
	: { readonly derived: { readonly [K in TKey]?: DerivedResult } };

/**
 * The keys of an element of a registration that may hold a reference: those it lists as `bindable` that its schema can
 * take, or `never` when it lists none.
 *
 * @remarks
 * A registration typed by hand knows its keys only as strings, so each key its schema can take may be one: a type that
 * left one out would claim a literal where a document writes a reference. `defaultValue` is not among them, as
 * normalization takes its reference out of the element.
 */
export type BindableKeysOf<TRegistration> = 'bindable' extends keyof TRegistration
	? NonNullable<TRegistration['bindable' & keyof TRegistration]> extends readonly (infer TKey extends string)[]
		? string extends TKey
			? Exclude<BindableKey<TRegistration['schema' & keyof TRegistration]>, 'defaultValue'>
			: Extract<TKey, BindableKey<TRegistration['schema' & keyof TRegistration]>>
		: never
	: never;

/**
 * A config with each bindable key also accepting a reference, which is how a document that binds it carries it.
 *
 * @remarks The mapped type keeps the modifiers of each key, so a key the schema always fills stays required.
 */
export type WithBoundKeys<TConfig, TKey extends string> = [TKey] extends [never]
	? TConfig
	: { [K in keyof TConfig]: K extends TKey ? TConfig[K] | DerivedReferenceInput : TConfig[K] };

/** `TElements`, a map of element configs by `$type`, with the keys `TKeys` names for each also taking a reference. */
export type WithBoundElements<TElements, TKeys> = {
	[T in keyof TElements]: T extends keyof TKeys
		? WithBoundKeys<TElements[T], Extract<TKeys[T], string>>
		: TElements[T];
};

/**
 * The bindable keys at which the elements of a list, or elements inside them, hold a reference, as `{ type, key }` members.
 *
 * @remarks
 * `TSeen` holds the elements of the open lists already walked: the authoring union of an engine holds itself, so a
 * config typed by it ends there. A literal config is made of tuples, which are each walked.
 */
type BoundIn<TList, TKeys, TSeen = never> =
	TList extends ReadonlyArray<infer E>
		? BoundInElement<E, TKeys, TSeen, number extends TList['length'] ? E : never>
		: never;

type BoundInElement<TElement, TKeys, TSeen, TOpen> = TElement extends TSeen
	? never
	: | (TElement extends { readonly $type: infer T extends keyof TKeys & string }
				? BoundAt<TElement, T, Extract<TKeys[T], keyof TElement>>
				: never)
		| (TElement extends { readonly elements?: infer C } ? BoundIn<C, TKeys, TSeen | TOpen> : never);

type BoundAt<TElement, TType, TKey extends keyof TElement> = {
	[K in TKey]: [Extract<TElement[K], DerivedReferenceInput>] extends [never] ? never : { type: TType; key: K };
}[TKey];

type BoundInForm<TConfig, TKeys> = TConfig extends { readonly steps: ReadonlyArray<infer S> }
	? S extends { readonly elements: infer C }
		? BoundIn<C, TKeys>
		: never
	: never;

type WrittenKeys<TBound, TType> = TBound extends { type: TType; key: infer TKey extends string } ? TKey : never;

/**
 * `TElements` as the form `TConfig` writes it: a key takes a reference only for a `$type` the config binds it on.
 *
 * @remarks A config that binds nothing gets `TElements` itself. One that is not a literal may bind any key it types as a reference.
 */
export type ElementsOfConfig<TConfig, TElements, TKeys> =
	BoundInForm<TConfig, TKeys> extends infer TBound
		? [TBound] extends [never]
			? TElements
			: { [T in keyof TElements]: WithBoundKeys<TElements[T], WrittenKeys<TBound, T>> }
		: never;
