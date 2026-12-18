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
 * The keys of a schema that an element may declare `bindable`: the ones its authored shape may leave out, since a bound
 * prop is what the schema makes of an absent value until the derivation has a result.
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

/** The keys a registration lists as `bindable`, or `never` when it lists none or its keys are only known as strings. */
export type BindableKeysOf<TRegistration> = 'bindable' extends keyof TRegistration
	? NonNullable<TRegistration['bindable' & keyof TRegistration]> extends readonly (infer TKey extends string)[]
		? string extends TKey
			? never
			: TKey
		: never
	: never;

/** A config with each bindable key also accepting a reference, which is how a document and a normalized element carry it. */
export type WithBoundKeys<TConfig, TKey extends string> = [TKey] extends [never]
	? TConfig
	: Omit<TConfig, TKey> & { [K in TKey & keyof TConfig]?: TConfig[K] | DerivedReferenceInput };

/**
 * A config as a value declaration reads it: each bindable key may be `undefined`, since a declaration is also called where the
 * result of a derivation cannot be known.
 *
 * @remarks Where no key is bindable, or the keys are only known as strings, the config as it is.
 */
export type WithUnknownBoundKeys<TConfig, TKey extends string> = [TKey] extends [never]
	? TConfig
	: string extends TKey
		? TConfig
		: Omit<TConfig, TKey> & { [K in TKey & keyof TConfig]: TConfig[K] | undefined };
