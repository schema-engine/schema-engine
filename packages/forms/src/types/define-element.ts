import type { CheckChildPaths } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { ElementMetadata } from './metadata.js';
import type {
	ContainerKind,
	ElementChildPaths,
	DerivedRules,
	InputRegistration,
	StaticRegistration,
	ValueDeclaration,
} from './registration.js';
import type { NormalizedElementConfig } from '../lib/normalized-form-config.js';
import type { ValidationRegistrationConstraint } from '../schemas/validation/types.js';
import type { AppearanceAxisList } from '@schema-engine/layout';
import type { BindableKey, BoundProps, WithUnknownBoundKeys } from './bound-props.js';

type InferOutput<TSchema> = TSchema extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<TSchema> : never;

/**
 * Rewrite container `elements` to the normalized children the renderer receives.
 * Parent schemas only require `$type`; the engine supplies frozen, validated children.
 */
export type WithNormalizedChildren<T> = T extends { elements: unknown[] }
	? Omit<T, 'elements'> & { readonly elements: ReadonlyArray<NormalizedElementConfig> }
	: T;

export type ElementRenderProps<TSchema extends StandardSchemaV1, THandlers = unknown> = WithNormalizedChildren<
	InferOutput<TSchema>
> & {
	/** Stable array-item identity overlaid at render time. Not part of authoring. */
	instanceId?: string;
} & THandlers;

export type DefineElementRegistration<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TProps,
	TBindable extends string = never,
> = {
	$type: TType;
	schema: TSchema;
	metadata: ElementMetadata;
	appearanceAxes?: AppearanceAxisList;
	/** The keys a document may bind to a derivation result: see {@link StaticRegistration.bindable}. */
	bindable?: readonly TBindable[];
	render: (props: TProps & BoundProps<TBindable>) => unknown;
};

/** The declarations of a container: where its children are, and how they make its value. It declares no `value`. */
type ContainerDeclaration<
	TKind extends ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined,
> = {
	childPaths: TChildPaths & ElementChildPaths;
	containerKind?: TKind;
	value?: never;
	falseIsUnanswered?: never;
};

/**
 * The declarations of an input that is not a container: it declares `value`, and neither `childPaths` nor
 * `containerKind`. A schema that declares `elements` is the migration error instead: the required
 * `elementsWithoutChildPaths` names the `$type` to fix.
 */
type ValueDeclarationOf<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TValue extends StandardSchemaV1,
	TBindable extends string = never,
> =
	DeclaresChildren<InferOutput<TSchema>> extends true
		? {
				readonly elementsWithoutChildPaths: TType;
				childPaths?: undefined;
				containerKind?: undefined;
				value?: never;
				falseIsUnanswered?: never;
			}
		: {
				childPaths?: undefined;
				containerKind?: undefined;
				value: ValueDeclaration<
					WithUnknownBoundKeys<WithNormalizedChildren<InferOutput<TSchema>>, NoInfer<TBindable>>,
					TValue
				>;
				/** See {@link InputRegistration.falseIsUnanswered}. */
				falseIsUnanswered?: boolean;
			};

/**
 * What an input declares about its value, by one rule: it declares `childPaths` (a container) or it declares `value`.
 *
 * @remarks
 * A container holds its children under `elements`, so its value is its children's and it declares no `value`; it may
 * set `containerKind` (`'object'` when it does not). Any other input must declare `value`, which is how a registration
 * whose control writes a value the engine cannot check is a type error, and it cannot set `containerKind`. A schema
 * that declares `elements` without `childPaths` is the migration error: the required `elementsWithoutChildPaths` names
 * the `$type` to fix. A schema that merely allows any key (an index signature) does not declare `elements`.
 *
 * A union, so that `childPaths` and `containerKind` are inferred from the argument itself and never from a condition on
 * a type parameter that is still being inferred.
 */
export type InputValueDeclaration<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TValue extends StandardSchemaV1,
	TKind extends ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined,
	TBindable extends string = never,
> = ContainerDeclaration<TKind, TChildPaths> | ValueDeclarationOf<TType, TSchema, TValue, TBindable>;

/** {@link InputValueDeclaration} of an input whose `childPaths` is known: the one declaration it has. */
export type ResolvedInputDeclaration<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TValue extends StandardSchemaV1,
	TKind extends ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined,
	TBindable extends string = never,
> = [TChildPaths] extends [ElementChildPaths]
	? ContainerDeclaration<TKind, TChildPaths>
	: ValueDeclarationOf<TType, TSchema, TValue, TBindable>;

/** Whether a schema output declares `elements`: a key of its own, or an array typed beside an index signature. */
type DeclaresChildren<TOutput> = 'elements' extends keyof TOutput
	? string extends keyof TOutput
		? TOutput extends { elements?: readonly unknown[] }
			? true
			: false
		: true
	: false;

type DefineInputRegistration<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TProps,
	TValue extends StandardSchemaV1,
	TKind extends ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined,
	TBindable extends string,
> = DefineElementRegistration<TType, TSchema, TProps, TBindable> & {
	validations?: readonly ValidationRegistrationConstraint[];
	derivedRules?: DerivedRules<WithUnknownBoundKeys<WithNormalizedChildren<InferOutput<TSchema>>, NoInfer<TBindable>>>;
} & InputValueDeclaration<TType, TSchema, TValue, TKind, TChildPaths, TBindable>;

/**
 * The argument of `defineStatic`: a display-only element holds no children, so a schema that declares `elements` is the
 * migration error, the required `elementsWithoutChildPaths`. A container is made with `defineInput`.
 */
type DefineElementArg<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TProps,
	TBindable extends string,
> = WithNormalizedChildren<InferOutput<TSchema>> & BoundProps<TBindable> extends TProps
	? DefineElementRegistration<TType, TSchema, TProps, TBindable> &
			(DeclaresChildren<InferOutput<TSchema>> extends true
				? { readonly elementsWithoutChildPaths: TType }
				: unknown)
	: never;

/**
 * The registry's check of the child paths a registration declares, for an input: a path the schema does not declare is
 * `childPathNotInSchema` and a list path over a slot that is no array is `listPathNotAnArray`.
 */
export type CheckedChildPaths<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TChildPaths extends ElementChildPaths | undefined,
> = CheckChildPaths<{ $type: TType; schema: TSchema; childPaths: TChildPaths }>;

type DefineInputArg<
	TType extends string,
	TSchema extends StandardSchemaV1,
	TProps,
	TValue extends StandardSchemaV1,
	TKind extends ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined,
	TBindable extends string,
> = WithNormalizedChildren<InferOutput<TSchema>> & BoundProps<TBindable> extends TProps
	? DefineInputRegistration<TType, TSchema, TProps, TValue, TKind, TChildPaths, TBindable>
	: never;

/**
 * Register an input element while preserving schema input/output inference.
 *
 * Form authors supply schema input (defaults stay optional). The render function
 * must accept schema output, with container `elements` already normalized.
 * `validations` are registered when the element is added to a form engine.
 *
 * `value` declares the value the control writes, as a function of the configured element
 * (see {@link ValueDeclaration}); it is required unless the input is a container, which declares
 * `childPaths: [{ keys: ['elements'], list: true }]` instead (see {@link ElementChildPaths}).
 *
 * It sets the registration's `kind` to `'input'`, which is what the engine reads to require `value`, not the metadata category.
 *
 * `bindable` lists the keys of the schema's output that a document may bind to a derivation result (see
 * {@link StaticRegistration.bindable}); `render` then also receives `derived`.
 *
 * The keys are checked when an engine is built (see {@link StaticRegistration.bindable}), so a registration written by hand is checked as well.
 */
export function defineInput<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TProps = WithNormalizedChildren<InferOutput<TSchema>>,
	TValue extends StandardSchemaV1 = never,
	const TKind extends ContainerKind | undefined = undefined,
	const TChildPaths extends ElementChildPaths | undefined = undefined,
	const TBindable extends BindableKey<TSchema> = never,
>(
	registration: DefineInputArg<TType, TSchema, TProps, TValue, TKind, TChildPaths, TBindable> &
		CheckedChildPaths<TType, TSchema, TChildPaths>,
): InputRegistration<TType, TSchema, TProps, TValue, TKind, TChildPaths, TBindable> {
	return { ...registration, kind: 'input' } as unknown as InputRegistration<
		TType,
		TSchema,
		TProps,
		TValue,
		TKind,
		TChildPaths,
		TBindable
	>;
}

/**
 * Register a display-only element while preserving schema input/output inference.
 *
 * It sets the registration's `kind` to `'static'`, so the engine asks it for no `value`, whatever its metadata category.
 *
 * `bindable` lists the keys of the schema's output that a document may bind to a derivation result (see
 * {@link StaticRegistration.bindable}); `render` then also receives `derived`.
 *
 * The keys are checked when an engine is built (see {@link StaticRegistration.bindable}), so a registration written by hand is checked as well.
 */
export function defineStatic<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TProps = WithNormalizedChildren<InferOutput<TSchema>>,
	const TBindable extends BindableKey<TSchema> = never,
>(
	registration: DefineElementArg<TType, TSchema, TProps, TBindable>,
): StaticRegistration<TType, TSchema, TProps, TBindable> {
	return { ...registration, kind: 'static' } as StaticRegistration<TType, TSchema, TProps, TBindable>;
}
