import type { Brand } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { ElementMetadata } from './metadata.js';
import type { WithNormalizedChildren } from './define-element.js';
import type { BuilderActionBaseContext } from './actions.js';
import type { FormActionTrigger } from '../actions/triggers.js';
import type {
	ActionRegistration,
	ActionConfigBase,
	AnyActionRegistration as ActionsAnyActionRegistration,
} from '@schema-engine/actions';
import type { ValidationRegistrationConstraint } from '../schemas/validation/types.js';
import type { DerivedRule } from '../schemas/validation/utils.js';
import type { BindableKey, BoundProps } from './bound-props.js';
import type { AppearanceAxisList, RecipeMetadata, SlotAppearanceAxes } from '@schema-engine/layout';

/**
 * Input element registration - form inputs, selects, checkboxes, and interactive elements.
 *
 * `TSchema` is the concrete Standard Schema. Authoring uses its input type;
 * `render` receives its output type (defaults and transforms applied).
 *
 * @template TType - Element type identifier
 * @template TSchema - Concrete registration schema
 * @template TProps - Framework-specific props (must accept schema output)
 * @template TValue - Schema of the value the control writes, as {@link ValueDeclaration} returns it
 * @template TKind - The `containerKind` the registration declares, which the form's values type reads
 * @template TChildPaths - The `childPaths` the registration declares: present exactly when it is a container
 * @template TBindable - The keys of the schema's output that `bindable` lists, which a document may bind to a derivation
 */
export type InputRegistration<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TProps = TSchema extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<TSchema> : unknown,
	TValue extends StandardSchemaV1 = StandardSchemaV1,
	TKind extends ContainerKind | undefined = ContainerKind | undefined,
	TChildPaths extends ElementChildPaths | undefined = ElementChildPaths | undefined,
	TBindable extends string = never,
> = {
	$type: TType;
	/** Set by `defineInput`: an input holds a value, or is a container whose value is its children's. See {@link ElementKind}. */
	kind: 'input';
	schema: TSchema;
	/**
	 * How the children of a container make its value: `'object'` (the default) or `'array'` rows.
	 *
	 * @remarks Meaningful only with `childPaths`; the engine rejects it without them.
	 */
	containerKind?: TKind;
	/**
	 * Where this element holds its children, which makes it a container: `[{ keys: ['elements'], list: true }]`, with `accepts`
	 * to limit the `$type`s it takes. See {@link ElementChildPaths}.
	 */
	childPaths?: TChildPaths;
	/**
	 * Appearance axes this element supports (`['size']`); undeclared axes fail validation on it.
	 *
	 * @remarks Values the form, step or a containing element picks for a supported axis reach this element.
	 */
	appearanceAxes?: AppearanceAxisList;
	metadata: ElementMetadata;
	/**
	 * The keys of `schema` that a document may bind to a derivation result with `{ $from, path? }` instead of a literal.
	 *
	 * @remarks See {@link StaticRegistration.bindable}.
	 */
	bindable?: readonly TBindable[];
	render: (props: TProps & BoundProps<Extract<TBindable, BindableKey<TSchema>>>) => unknown;
	validations?: readonly ValidationRegistrationConstraint[];
	/**
	 * The value this element's control writes, as a schema of its configured instance.
	 *
	 * @remarks
	 * Required by `defineInput` exactly when there is no `childPaths`: a container declares none,
	 * since the engine composes its value from its children. The engine checks each submission against it,
	 * and `createFormEngine` rejects an input that has none. See {@link ValueDeclaration}.
	 */
	value?: ValueDeclaration<WithNormalizedChildren<StandardSchemaV1.InferOutput<TSchema>>, TValue>;
	/**
	 * Whether the control's `false` means it holds no answer, as an unticked checkbox does, so `required` refuses it.
	 *
	 * @remarks
	 * Set on the default `checkbox` and `switch`: HTML reports a required checkbox `valueMissing` until it is ticked.
	 * Leave it out where `false` is an answer, such as a yes or no input with boolean values, so `required` accepts it.
	 * The submission schema refuses `false` too where the field's key is required in it. Only an input that declares
	 * `value` can set it.
	 */
	falseIsUnanswered?: boolean;
	/** The rules the element derives from its own keys, such as a number's `min`, `max` and `step`. See {@link DerivedRules}. */
	derivedRules?: DerivedRules<WithNormalizedChildren<StandardSchemaV1.InferOutput<TSchema>>>;
};

/**
 * The rules a configured element derives from its own keys, which `validateForm` merges into its `rules`.
 *
 * @remarks
 * Each is an ordinary rule with no text of its own, so the issue formatter words it like an authored one, and a hard
 * bound, merged by `mergeDerivedRules` as a list's `minItems` and `maxItems` are: an authored blocking rule of its
 * `$type` that `heldBy` accepts takes its place, a looser one cannot relax it (both apply, with a warning), and a
 * `warning` rule adds advice on top. Merged once, into the validated config, so every check reads the same rules.
 */
export type DerivedRules<TConfig = never> = (config: TConfig) => readonly DerivedRule[];

/**
 * The value schema of one configured element: the Standard Schema of what its control writes.
 *
 * @remarks
 * A function of the configuration so the check can be exact: a select's `options` become an enum (an array of it
 * with `multiple`) and a rating's `max` a bound. The schema describes the value of a field that was written; that
 * a field may be absent, or empty, is the form's business (see `FormEngine.submissionSchema`): an empty string or
 * `null` is not set, so the schema does not run on it unless the field is required (a blocking `required` rule, no
 * `constraints` or `disabled` on it or a container around it, and no `constraints` on its step), since an optional field left empty must still submit. A
 * schema such as `z.string().check(z.minLength(1))` therefore refuses `''` only on a required field; to ask for a
 * value, add the `required` rule. An empty list or object is a value, which the schema checks. Any Standard
 * Schema works; a JSON Schema of the submission is exported only where these schemas can produce one.
 */
export type ValueDeclaration<TConfig = never, TValue extends StandardSchemaV1 = StandardSchemaV1> = (
	config: TConfig,
) => TValue;

/**
 * What an element registration is, which `defineInput` and `defineStatic` set and the engine reads.
 *
 * @remarks
 * The two helpers build the same kind of object otherwise, so the kind is the one thing that says whether the
 * element holds a value: an `input` must declare `value` unless it declares `childPaths`, and a `static`
 * element declares none, whatever its metadata says. A registration written by hand states its `kind`, and the
 * engine rejects one that does not.
 */
export type ElementKind = 'input' | 'static';

/**
 * Static element registration - display-only elements without event handlers.
 *
 * @template TBindable - The keys of the schema's output that `bindable` lists, which a document may bind to a derivation
 */
export type StaticRegistration<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TProps = TSchema extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<TSchema> : unknown,
	TBindable extends string = never,
> = {
	$type: TType;
	/** Set by `defineStatic`: a static element holds no value. See {@link ElementKind}. */
	kind: 'static';
	schema: TSchema;
	/** A static element holds no children: only an input can be a container. `createFormEngine` rejects one that sets it. */
	childPaths?: undefined;
	/**
	 * Appearance axes this element supports (`['size']`); undeclared axes fail validation on it.
	 *
	 * @remarks Values the form, step or a containing element picks for a supported axis reach this element.
	 */
	appearanceAxes?: AppearanceAxisList;
	metadata: ElementMetadata;
	/**
	 * The keys of `schema` that a document may bind to a derivation result with `{ $from, path? }` instead of a literal.
	 *
	 * @remarks
	 * `schema` stays the resolved shape, which is what `render` receives, so any Standard Schema works. The engine widens the
	 * authored shape at these keys, exports it as `anyOf` in the JSON Schema, and checks the resolved value against the
	 * key's own schema for each element that binds it. A key is bindable only when it accepts an absent value (optional or
	 * defaulted), since a bound prop is what the schema makes of an absent value until the derivation has a result. A key a
	 * Zod object schema lacks or requires is not bindable, so a registration that changes the schema of a contract still
	 * builds, and a document that binds the key is `forms/unbindable-key`. Building an engine throws a `RegistryError`
	 * with code `invalid-bindable` for `$type`, `elements`, `appearance`, `derived` and `defaultValue`, which the engine
	 * owns. `render` also receives `derived`, the held result of each bound key.
	 */
	bindable?: readonly TBindable[];
	render: (props: TProps & BoundProps<Extract<TBindable, BindableKey<TSchema>>>) => unknown;
};

/**
 * View recipe registration — code-defined wiring of shell and slot blocks.
 *
 * @template TType - Recipe type identifier
 * @template TSchema - Concrete view schema
 */
export type RecipeRegistration<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
	TRender = unknown,
> = Brand<
	{
		$type: TType;
		kind: import('../recipes/types.js').RecipeKind;
		slots: import('../recipes/types.js').RecipeSlot[];
		schema: TSchema;
		metadata: RecipeMetadata;
		slotDefaults?: Partial<Record<import('../recipes/types.js').RecipeSlot, Record<string, unknown>>>;
		/** Appearance axes each slot supports; see {@link import('../recipes/types.js').RecipeSpec.appearanceAxes}. */
		appearanceAxes?: SlotAppearanceAxes<import('../recipes/types.js').RecipeSlot>;
		/**
		 * The schema of each declared slot; see {@link import('@schema-engine/layout').ProtocolRecipeRegistration.slotSchemas}.
		 *
		 * @remarks
		 * The JSON Schema export reads it to list each slot. A registration written by hand may leave it out.
		 */
		slotSchemas?: Readonly<Partial<Record<import('../recipes/types.js').RecipeSlot, StandardSchemaV1>>>;
		/** Adapter render payload (shell + slot components). */
		render: TRender;
	},
	'Recipe'
>;

/**
 * The arguments of an action as its schema types them, or nothing when the schema takes none.
 *
 * @remarks
 * A schema for no arguments, such as `z.object({})`, types its input and output as `Record<string, never>`. Intersected with the base keys it
 * would turn `id` and every other base key into `never`, so it stands for no arguments instead.
 */
export type ActionArguments<TOutput> = string extends keyof TOutput
	? TOutput[string] extends never
		? unknown
		: TOutput
	: TOutput;

/**
 * The config of a form action: the keys the engine owns plus the output of the registration's schema.
 *
 * @template TType - The action type identifier
 * @template TSchema - The registration's schema, which lists the action's own arguments only
 */
export type BuilderActionConfig<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
> = ActionConfigBase<TType> & ActionArguments<StandardSchemaV1.InferOutput<TSchema>>;

/**
 * Action registration object for forms.
 *
 * This extends the base ActionRegistration from @schema-engine/actions,
 * specialized with form-specific base context and trigger types.
 * Action handlers receive schema output at runtime. `schema` keeps the
 * concrete Standard Schema so authoring input and execute output stay distinct.
 *
 * @template TType - The action type identifier
 * @template TSchema - Concrete registration schema
 */
export type BuilderActionRegistration<
	TType extends string = string,
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
> = Omit<
	ActionRegistration<BuilderActionConfig<TType, TSchema>, BuilderActionBaseContext, FormActionTrigger>,
	'schema' | '$type'
> & {
	$type: TType;
	schema: TSchema;
};

/** Whether the named children of a container make an object or a list of rows. */
export type ContainerKind = 'object' | 'array';

/**
 * The one child path an element container declares: its children are under `elements`.
 *
 * @remarks
 * The registry's own syntax (`ChildPath`), narrowed to the key forms reads. The key is fixed because value paths,
 * field scopes, grids and the submission shape all read `elements`; widening it later is additive. `list` is required:
 * the children are a list, so the walk reports anything else as `registry/not-a-list` and the export types the slot as an
 * array. `accepts` is a
 * closed list of the `$type`s the container takes: an element outside it is a `registry/not-accepted` issue at its
 * `$type`. The schema still declares `elements` (`elementChildrenSchema` is its schema), and only an input can be a
 * container.
 */
export type ElementChildPaths = readonly [
	{ readonly keys: readonly ['elements']; readonly list: true; readonly accepts?: readonly string[] },
];

/**
 * @remarks Runtime storage erases each registration's schema and render props;
 * factories enforce their relationship before registrations enter this boundary.
 */
export type AnyElementRegistration =
	| InputRegistration<
			string,
			any,
			any,
			StandardSchemaV1,
			ContainerKind | undefined,
			ElementChildPaths | undefined,
			string
	  >
	| StaticRegistration<string, any, any, string>;

/** @remarks Runtime recipe storage accepts heterogeneous schema types checked by the recipe factory. */
export type AnyRecipeRegistration = RecipeRegistration<string, any>;

/** @remarks Runtime action storage erases concrete configuration output checked at registration time. */
export type AnyActionRegistration = ActionsAnyActionRegistration<BuilderActionBaseContext, FormActionTrigger>;
