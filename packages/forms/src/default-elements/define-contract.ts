import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { BindableKey } from '../types/bound-props.js';
import type {
	CheckedChildPaths,
	DefineElementRegistration,
	InputValueDeclaration,
	ResolvedInputDeclaration,
} from '../types/define-element.js';
import type { ContainerKind, ElementChildPaths, InputRegistration, StaticRegistration } from '../types/registration.js';

/**
 * An input element without the part a renderer adds: its `$type`, schema, value declaration, container kind,
 * appearance axes and metadata.
 *
 * @remarks
 * `render` and `validations` are what a renderer binds, so a contract holds neither. `value` is required exactly when
 * there is no `childPaths`, as `defineInput` requires it, so a contract spread into `defineInput` keeps both.
 */
export type InputContract<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TValue extends StandardSchemaV1 = StandardSchemaV1,
	TKind extends ContainerKind | undefined = ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined = ElementChildPaths | undefined,
	TBindable extends string = never,
> = Omit<
	InputRegistration<TType, TSchema, never, TValue, TKind, TChildPaths, TBindable>,
	'render' | 'validations' | 'value' | 'containerKind' | 'childPaths'
> &
	ResolvedInputDeclaration<TType, TSchema, TValue, TKind, TChildPaths, TBindable>;

/** A display-only element without the `render` a renderer binds. */
export type StaticContract<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TBindable extends string = never,
> = Omit<StaticRegistration<TType, TSchema, never, TBindable>, 'render'>;

/**
 * Declare an input element's contract, with the same checks `defineInput` makes of its schema and `value`.
 *
 * @remarks
 * Binding a renderer's `render` to the contract gives the registration `defineInput` would have built.
 */
export function defineInputContract<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	TValue extends StandardSchemaV1 = never,
	const TKind extends ContainerKind | undefined = undefined,
	const TChildPaths extends ElementChildPaths | undefined = undefined,
	const TBindable extends BindableKey<TSchema> = never,
>(
	contract: Omit<DefineElementRegistration<TType, TSchema, never, TBindable>, 'render'> &
		Pick<
			InputRegistration<
				TType,
				TSchema,
				never,
				StandardSchemaV1,
				ContainerKind | undefined,
				ElementChildPaths | undefined,
				TBindable
			>,
			'derivedRules'
		> &
		InputValueDeclaration<TType, TSchema, TValue, TKind, TChildPaths, TBindable> &
		CheckedChildPaths<TType, TSchema, TChildPaths>,
): InputContract<TType, TSchema, TValue, TKind, TChildPaths, TBindable> {
	return { ...contract, kind: 'input' } as unknown as InputContract<
		TType,
		TSchema,
		TValue,
		TKind,
		TChildPaths,
		TBindable
	>;
}

/** Declare a display-only element's contract. */
export function defineStaticContract<
	const TType extends string,
	TSchema extends StandardSchemaV1,
	const TBindable extends BindableKey<TSchema> = never,
>(
	contract: Omit<DefineElementRegistration<TType, TSchema, never, TBindable>, 'render'>,
): StaticContract<TType, TSchema, TBindable> {
	return { ...contract, kind: 'static' } as StaticContract<TType, TSchema, TBindable>;
}
