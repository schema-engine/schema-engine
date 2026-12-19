import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { ValidationRegistrationConstraint } from '../schemas/validation/types.js';
import type { AppearanceAxisList, SlotAppearanceAxes } from '@schema-engine/layout';
import type { ContainerKind } from '../types/registration.js';
import type { ChildPath } from '@schema-engine/registry';
import type { derivationSupport } from '../derivations/support.js';
import type { BindableKeysOf, ElementsOfConfig, WithBoundElements } from '../types/bound-props.js';
import type { AuthoringRequiredKeys } from '../types/required-in-authoring.js';

/** Coerce inferred registration maps into the engine generic constraint. */
export type AsRegistrationMap<T> = T extends Record<string, unknown> ? T : Record<never, never>;

/**
 * Config input type from a registration schema, without `$type`.
 *
 * Form authors supply this shape: defaults stay optional, transforms apply
 * at `defineForm` / `validateForm` time.
 */
export type ExtractSchemaType<TSchema> = TSchema extends StandardSchemaV1
	? RequireKeys<
			Omit<StandardSchemaV1.InferInput<TSchema>, '$type'>,
			AuthoringRequiredKeys<TSchema> & keyof Omit<StandardSchemaV1.InferInput<TSchema>, '$type'>
		>
	: Record<string, unknown>;

type RequireKeys<TConfig, TKey extends keyof TConfig> = [TKey] extends [never]
	? TConfig
	: Omit<TConfig, TKey> & { [K in TKey]-?: Exclude<TConfig[K], undefined> };

/**
 * Config output type from a registration schema.
 * Components receive this shape after defaults and transforms.
 */
export type ExtractSchemaOutput<TSchema> = TSchema extends StandardSchemaV1
	? StandardSchemaV1.InferOutput<TSchema>
	: unknown;

/**
 * Extract type identifier from a registration object.
 */
export type ExtractTypeId<T> = T extends { $type: infer K } ? K : never;

/**
 * What a registration contributes to a map of the engine: its config as authors write it (`input`), its parsed
 * config (`output`), the keys of it a document may bind (`bindable`), or what its control writes (`value`).
 */
export type RegistrationMapMode = 'input' | 'output' | 'bindable' | 'value';

/**
 * What a registration says about the value of the elements it types, for the values type of a form.
 *
 * @remarks
 * An input that holds its own value is `{ value }`, the output type of its declared schema. A container (it declares
 * `childPaths`) is `{ container }`, which tells whether its children make an object (the default) or a list of rows
 * by its `containerKind`. A static
 * element has neither, so it is no key of the map and contributes no value.
 */
export type ValueEntry =
	| { readonly value: unknown; readonly container?: undefined }
	| { readonly container: ContainerKind; readonly value?: undefined };

type ValueEntryOf<R> = 'value' extends keyof R
	? [NonNullable<R[keyof R & 'childPaths']>] extends [never]
		? NonNullable<R[keyof R & 'value']> extends (config: never) => infer V
			? [V] extends [StandardSchemaV1]
				? { readonly value: StandardSchemaV1.InferOutput<V> }
				: never
			: never
		: [NonNullable<R[keyof R & 'containerKind']>] extends [never]
			? { readonly container: 'object' }
			: { readonly container: NonNullable<R[keyof R & 'containerKind']> }
	: never;

type ConfigMapFromRegistration<R, TMode extends RegistrationMapMode = 'input'> = R extends {
	$type: infer K extends string;
	schema: infer S;
}
	? TMode extends 'value'
		? [ValueEntryOf<R>] extends [never]
			? Record<never, never>
			: Record<K, ValueEntryOf<R>>
		: S extends StandardSchemaV1
			? TMode extends 'bindable'
				? Record<K, BindableKeysOf<R>>
				: Record<
						K,
						TMode extends 'output' ? Omit<StandardSchemaV1.InferOutput<S>, '$type'> : ExtractSchemaType<S>
					>
			: Record<never, never>
	: Record<never, never>;

/**
 * Merge open arrays of registrations. Duplicate `$type` keys become a union of
 * configs because TypeScript cannot see registration order. Runtime is last-wins;
 * pass a tuple or an inline array for last-wins typing.
 */
type UnionMergeMaps<U> = {
	[K in U extends unknown ? keyof U : never]: U extends Record<K, infer V> ? V : never;
};

export type MergeRegistrationMaps<T extends readonly unknown[], TMode extends RegistrationMapMode = 'input'> = [
	T[number],
] extends [never]
	? Record<never, never>
	: UnionMergeMaps<ConfigMapFromRegistration<T[number], TMode>>;

/** Later keys in `Override` replace matching keys in `Base`. Empty override maps preserve `Base`. */
export type LastWinsMerge<Base extends Record<string, unknown>, Override extends Record<string, unknown>> = [
	keyof Override,
] extends [never]
	? Base
	: Omit<Base, keyof Override> & Override;

type IsFixedLengthTuple<T extends readonly unknown[]> = number extends T['length'] ? false : true;

type FoldRegistrationMapsLastWins<
	T extends readonly unknown[],
	TMode extends RegistrationMapMode = 'input',
> = T extends readonly [infer Head, ...infer Tail extends readonly unknown[]]
	? LastWinsMerge<ConfigMapFromRegistration<Head, TMode>, FoldRegistrationMapsLastWins<Tail, TMode>>
	: Record<never, never>;

/**
 * Duplicate `$type` contract:
 * - Runtime always last-wins.
 * - Tuple / inline arrays: last-wins in the type.
 * - Open arrays (`T[]`): union of configs for the same `$type`.
 */
export type MergeRegistrationMapsLastWins<T extends readonly unknown[], TMode extends RegistrationMapMode = 'input'> = [
	T[number],
] extends [never]
	? Record<never, never>
	: IsFixedLengthTuple<T> extends true
		? FoldRegistrationMapsLastWins<T, TMode>
		: MergeRegistrationMaps<T, TMode>;

/** Engine element/recipe map for a registration list (see {@link MergeRegistrationMapsLastWins}). */
export type MergedRegistrationMap<T extends readonly unknown[]> = AsRegistrationMap<MergeRegistrationMapsLastWins<T>>;

/** Action registrations use the same last-wins merge as elements and recipes. */
export type MergedActionRegistrationMap<T extends readonly unknown[]> = MergedRegistrationMap<T>;

/** Structural Standard Schema check used to reject `{}` and primitives at the factory. */
export type StandardSchemaConstraint = {
	readonly '~standard': {
		readonly validate: (value: unknown) => unknown;
	};
};

export type ElementRegistrationConstraint = {
	readonly $type: string;
	/** Set by `defineInput` or `defineStatic`; a registration written by hand states it. */
	readonly kind: 'input' | 'static';
	readonly schema: StandardSchemaConstraint;
	readonly metadata: { readonly name: string; readonly category?: string };
	readonly render: (props: never) => unknown;
	readonly validations?: readonly ValidationRegistrationConstraint[];
	readonly containerKind?: ContainerKind;
	readonly childPaths?: readonly ChildPath[];
	readonly appearanceAxes?: AppearanceAxisList;
	readonly bindable?: readonly string[];
	readonly value?: (config: never) => StandardSchemaConstraint;
};

export type RecipeRegistrationConstraint = {
	readonly $type: string;
	readonly schema: StandardSchemaConstraint;
	readonly kind: 'single-step' | 'wizard';
	readonly slots: readonly string[];
	readonly appearanceAxes?: SlotAppearanceAxes;
	readonly slotSchemas?: Readonly<Partial<Record<string, StandardSchemaConstraint>>>;
	readonly metadata: { readonly name: string };
	readonly render: unknown;
};

export type ActionRegistrationConstraint = {
	readonly $type: string;
	readonly schema: StandardSchemaConstraint;
	readonly metadata: { readonly name: string };
	readonly execute: (...args: never[]) => unknown;
};

/** What `createFormEngine` accepts as a derivation registration: a `defineDerivation` result and no other object. */
export type DerivationRegistrationConstraint = {
	readonly $type: string;
	readonly schema: StandardSchemaConstraint;
	readonly input: StandardSchemaConstraint;
	readonly output: StandardSchemaConstraint;
	readonly metadata: { readonly name: string };
	readonly derive: (context: never) => unknown;
	readonly [derivationSupport]: unknown;
};

export type { ValidationRegistrationConstraint };

/** Whether a list of derivation registrations can hold one: an engine with none normalizes no reference. */
export type HasDerivations<T extends readonly unknown[]> = [T[number]] extends [never] ? false : true;

/**
 * What an engine knows of bindings: what a form that binds nothing holds, the keys each element `$type` can bind, and,
 * only when it registers a derivation to bind them to, `derives`.
 *
 * @remarks
 * `derives` is left out rather than `false`, so engine types that differ only in it stay assignable to each other, such
 * as an engine with no derivation to `ReturnType<typeof createFormEngine>`.
 */
export interface EngineBindings {
	literal: Record<string, unknown>;
	keys: Record<string, unknown>;
	derives?: true;
}

/**
 * A map of element configs by `$type` as an engine types it: itself, unless the engine registers a derivation, when
 * each bindable key also takes a reference.
 */
export type MaybeBoundElements<
	TElements extends Record<string, unknown>,
	TKeys extends Record<string, unknown>,
	TDerives extends boolean,
> = [TDerives] extends [false] ? TElements : WithBoundElements<TElements, TKeys>;

/**
 * The element maps of an engine: what any form of it may hold as `elements`, which is the parsed configs themselves
 * unless it registers a derivation, and the parts that is made of.
 */
export type EngineElementMaps<
	TLiteral extends Record<string, unknown>,
	TKeys extends Record<string, unknown>,
	TDerives extends boolean,
> = {
	elements: MaybeBoundElements<TLiteral, TKeys, TDerives>;
	bindings: { literal: TLiteral; keys: TKeys } & ([TDerives] extends [false] ? unknown : { derives?: true });
};

/** The bindings of `TOutputs`; maps written without them bind nothing. */
export type BindingsOf<TOutputs extends EngineOutputMaps> = TOutputs extends {
	bindings: infer TBindings extends EngineBindings;
}
	? TBindings
	: { literal: TOutputs['elements']; keys: Record<never, never> };

/** Whether a form of the engine can bind anything: it registers a derivation and an element with a bindable key. */
type CanBind<TBindings extends EngineBindings> = 'derives' extends keyof TBindings
	? [TBindings['keys'][keyof TBindings['keys']]] extends [never]
		? false
		: true
	: false;

/**
 * The element map of the form `defineForm` makes of `TConfig`: see {@link ElementsOfConfig}.
 *
 * @remarks
 * For an engine that can bind nothing it does not depend on `TConfig`, so such an engine stays assignable to a wider
 * engine type, such as `ReturnType<typeof createFormEngine>`.
 */
export type DefinedElements<TOutputs extends EngineOutputMaps, TConfig> =
	CanBind<BindingsOf<TOutputs>> extends true
		? AsRegistrationMap<ElementsOfConfig<TConfig, BindingsOf<TOutputs>['literal'], BindingsOf<TOutputs>['keys']>>
		: TOutputs['elements'];

/** Parsed config maps retain defaults and transforms independently of authoring input. */
export interface EngineOutputMaps {
	/** What a normalized form of the engine may hold, by element `$type`. */
	elements: Record<string, unknown>;
	/** Absent from maps written by hand, whose `elements` then bind nothing. */
	bindings?: EngineBindings;
	recipes: Record<string, unknown>;
	actions: Record<string, unknown>;
	/** What each element `$type` says about its value, a {@link ValueEntry}; read to type the values of a form. */
	values: Record<string, unknown>;
}

export type MergedOutputMap<T extends readonly unknown[]> = AsRegistrationMap<
	MergeRegistrationMapsLastWins<T, 'output'>
>;

/** The keys each element `$type` of a registration list can bind, last registration winning. */
export type MergedBindableMap<T extends readonly unknown[]> = AsRegistrationMap<
	MergeRegistrationMapsLastWins<T, 'bindable'>
>;

/** The value entry of each element `$type` of a registration list, last registration winning. */
export type MergedValueMap<T extends readonly unknown[]> = AsRegistrationMap<MergeRegistrationMapsLastWins<T, 'value'>>;
