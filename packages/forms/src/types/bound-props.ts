import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { DerivedResult } from '../derivations/types.js';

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
 * the schema makes of an absent value until the derivation has a result. An element binds those of its `bindable` keys
 * that are among them.
 */
export type BindableKey<TSchema> = TSchema extends StandardSchemaV1
	? Exclude<OptionalKeys<StandardSchemaV1.InferInput<TSchema>>, ReservedKey>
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
 * The keys a registration lists as `bindable` that its schema can take, or `never` when it lists none or its keys are
 * only known as strings.
 */
export type BindableKeysOf<TRegistration> = 'bindable' extends keyof TRegistration
	? NonNullable<TRegistration['bindable' & keyof TRegistration]> extends readonly (infer TKey extends string)[]
		? string extends TKey
			? never
			: Extract<TKey, BindableKey<TRegistration['schema' & keyof TRegistration]>>
		: never
	: never;

/** A config with each bindable key also accepting a reference, which is how a document and a normalized element carry it. */
export type WithBoundKeys<TConfig, TKey extends string> = [TKey] extends [never]
	? TConfig
	: Omit<TConfig, TKey> & { [K in TKey & keyof TConfig]?: TConfig[K] | DerivedReferenceInput };
