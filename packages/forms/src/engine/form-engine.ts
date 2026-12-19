import type { CsrfPolicy, FormFetch } from '../lib/form-fetch.js';
import type { FormIssueFormatter } from '../state-container/types.js';
import type { AnyRecipeRegistration } from '../types/registration.js';
import type { ActionRegistry, DerivationRegistry, ElementRegistry, RecipeRegistry } from '../registries/index.js';
import { supportOf } from '../derivations/support.js';
import { ComponentType } from './component-type.js';
import { logger } from '../lib/logger.js';
import type { StandardJSONSchemaV1 } from '../lib/standard-json-schema.js';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import * as z from 'zod/mini';
import type { FormConfigSchemaHoist, FormEngineSchemaArtifacts } from './schema-artifacts.js';
import {
	safeValidateFormConfig,
	validateElementConfig,
	validateFormConfig,
	type FormValidationResult,
} from '../lib/validate-form.js';
import type { NormalizedElementConfig, NormalizedFormConfig, ValuesBrand } from '../lib/normalized-form-config.js';
import type { ExactFormAppearance, ExactViewConfig, FormAuthoringInput } from '../builder/form-authoring.js';
import type {
	LastWinsMerge,
	EngineOutputMaps,
	MergedOutputMap,
	MergedBindableMap,
	MergedValueMap,
	MergedRegistrationMap,
	BindingsOf,
	DefinedElements,
	EngineElementMaps,
	HasDerivations,
	MaybeBoundElements,
	DerivationRegistrationConstraint,
	MergedActionRegistrationMap,
	ElementRegistrationConstraint,
	RecipeRegistrationConstraint,
	ActionRegistrationConstraint,
} from '../builder/types.utils.js';
import type { ExtendFormEngineOptions } from './create-form-engine.js';
import type { ValuesOf } from '../builder/form-values.js';
import type { FormValues } from '../runtime/types.js';
import { buildFormEngine } from './build-form-engine.js';
import { SchemaMetadataCatalog } from './schema-metadata-catalog.js';
import type { LayoutTheme, ResolvedAppearanceAxes } from '@schema-engine/layout';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import type { ValidationRegistrationConstraint } from '../schemas/validation/types.js';
import {
	describeRecipeFromRegistration,
	describeViewCatalogFromRecipes,
	getAuthoringInstructionsFromCatalog,
} from '../lib/authoring-catalog.js';
import type { RecipeDescriptor, ViewCatalog } from '../recipes/types.js';
import { generateZodJSONSchemaDocument } from '../lib/zod-json-schema.js';
import { createSubmissionSchema, type SubmissionSchema, type SubmissionSchemaConfig } from './submission-schema.js';
export * from './component-type.js';

/**
 * Engine registries - internal storage for all registered components.
 */
export interface EngineRegistries {
	elements: ElementRegistry;
	recipes: RecipeRegistry;
	actions: ActionRegistry;
	derivations: DerivationRegistry;
	schemaArtifacts: FormEngineSchemaArtifacts;
	layout: LayoutTheme;
	validationRegistry: ValidationRegistry;
	/** The validations passed to `createFormEngine`, kept so {@link FormEngine.extend} can rebuild the registry. */
	validations: readonly ValidationRegistrationConstraint[];
	defaultWizardRecipe?: string;
	formatIssue?: FormIssueFormatter;
	/** The engine's request function, with the CSRF policy applied. */
	fetch: FormFetch;
	/** The `fetch` given to `createFormEngine`, without the policy, so {@link FormEngine.extend} can rebuild. */
	baseFetch?: FormFetch;
	csrf?: CsrfPolicy;
	/** The origins a derivation may reach beside the page's, as `createFormEngine` was given them. */
	derivationOrigins: readonly string[];
}

/** What `validateForm` takes beside the config. */
export interface ValidateFormStrictOption {
	/**
	 * Refuse a constraint whose `field` resolves to no field the config declares, as an issue at the constraint's
	 * `field`, and an input of a derivation that reads such a field, as an issue at the input, instead of warning once.
	 *
	 * @remarks
	 * Off by default, since a host may render a field the config does not declare (React's `useFormField`) for a
	 * constraint to read. A server that publishes authored forms turns it on. A form this engine already normalized is
	 * checked too.
	 */
	readonly strict?: boolean;
}

/** {@link ValidateFormStrictOption} with the application's schema of the submitted values. */
export interface ValidateFormValuesOption<
	TSchema extends StandardSchemaV1 = StandardSchemaV1,
> extends ValidateFormStrictOption {
	readonly values: TSchema;
}

export class FormEngine<
	TElements extends Record<string, unknown> = Record<string, unknown>,
	TRecipes extends Record<string, unknown> = Record<string, unknown>,
	TActions extends Record<string, unknown> = Record<string, unknown>,
	TOutputs extends EngineOutputMaps = EngineOutputMaps,
	TAppearance extends Record<string, string> = ResolvedAppearanceAxes,
> {
	private readonly registries: EngineRegistries;
	private readonly schemaArtifacts: FormEngineSchemaArtifacts;
	private readonly layout: LayoutTheme;
	private readonly submissionSchemas = new WeakMap<object, SubmissionSchema>();

	/**
	 * Every request the engine makes goes through this: the `fetch` given to `createFormEngine`, or the global one,
	 * with the CSRF policy applied. Bindings and actions use it (`context.fetch`) so no one remembers a token.
	 */
	readonly fetch: FormFetch;

	/**
	 * The registered elements, read-only. `elements.get(id)` finds one, and `all()` and `keys()` list them in
	 * first-registration order, as frozen arrays.
	 */
	readonly elements: ElementRegistry;

	/** The registered view recipes, read-only, with the read side of {@link FormEngine.elements}. */
	readonly recipes: RecipeRegistry;

	/**
	 * The registered actions, read-only, with the read side of {@link FormEngine.elements}.
	 *
	 * @remarks
	 * It is a lookup the actions package reads: `new ActionDispatcher(engine.actions)` takes it as it is. The actions of a
	 * form are parsed by `validateForm`, which knows the options each form trigger takes; `parseActions(engine.actions, input)`
	 * knows none, so it refuses an entry whose trigger items carry one, such as the default `auto_save`.
	 */
	readonly actions: ActionRegistry;

	/**
	 * The registered derivations, read-only, with the read side of {@link FormEngine.elements}.
	 *
	 * @remarks The `derivations` of a form are parsed by `validateForm` against it, and the form runtime evaluates them.
	 */
	readonly derivations: DerivationRegistry;

	/** The registered validation rules, read-only, which also checks a rule of an element with `check`. */
	readonly validations: ValidationRegistry;

	/**
	 * @remarks
	 * Holds the registries it receives instead of copying them. Construct engines
	 * with `createFormEngine`; passing a registry that changes later is
	 * unsupported.
	 */
	constructor(registries: EngineRegistries) {
		this.registries = {
			elements: registries.elements,
			recipes: registries.recipes,
			actions: registries.actions,
			derivations: registries.derivations,
			schemaArtifacts: registries.schemaArtifacts,
			layout: registries.layout,
			validationRegistry: registries.validationRegistry,
			validations: registries.validations,
			defaultWizardRecipe: registries.defaultWizardRecipe,
			formatIssue: registries.formatIssue,
			fetch: registries.fetch,
			baseFetch: registries.baseFetch,
			csrf: registries.csrf,
			derivationOrigins: registries.derivationOrigins,
		};
		this.fetch = registries.fetch;
		this.schemaArtifacts = registries.schemaArtifacts;
		this.layout = registries.layout;
		this.elements = registries.elements;
		this.recipes = registries.recipes;
		this.actions = registries.actions;
		this.derivations = registries.derivations;
		this.validations = registries.validationRegistry;
	}

	/**
	 * The engine's immutable layout theme: grid vocabulary, appearance vocabulary, one id and one stylesheet.
	 *
	 * @remarks
	 * Compiled once when the engine is built (or taken as given from `createFormEngine({ layout })`).
	 * Renderers emit `css` with the rendered form markup, so SSR output is styled with no FOUC and
	 * no runtime injection, and put `id` on the form, grid and item elements as `data-se-theme`.
	 * Engines built on the same theme share its id; each renderer inlines an identical copy of the
	 * stylesheet per form.
	 */
	getLayout(): LayoutTheme {
		return this.layout;
	}

	/** The formatter of issues given to `createFormEngine`, which both renderer bindings read; `undefined` when none was. */
	getIssueFormatter(): FormIssueFormatter | undefined {
		return this.registries.formatIssue;
	}

	/** The CSRF policy given to `createFormEngine`, for a binding that adds a hidden input to a native post; `undefined` when there is none. */
	getCsrf(): CsrfPolicy | undefined {
		return this.registries.csrf;
	}

	/** The origins, beside the page's own, that the `fetch` a derivation receives may reach, from `createFormEngine({ derivationOrigins })`. */
	getDerivationOrigins(): readonly string[] {
		return this.registries.derivationOrigins;
	}

	getSummary() {
		return {
			elements: {
				count: this.registries.elements.size,
				ids: [...this.elements.keys()],
			},
			recipes: {
				count: this.registries.recipes.size,
				ids: [...this.recipes.keys()],
			},
			actions: {
				count: this.registries.actions.size,
				types: [...this.actions.keys()],
			},
			derivations: {
				count: this.registries.derivations.size,
				types: [...this.derivations.keys()],
			},
		};
	}

	/**
	 * Validate external JSON against this engine's registrations.
	 * Applies defaults and schema transforms. Prefer {@link defineForm} when authoring in TypeScript.
	 * Returns a frozen {@link NormalizedFormConfig} owned by this engine.
	 *
	 * @remarks
	 * The `values` overload comes first, so an options object typed by a variable that holds `values` keeps its schema's
	 * output type rather than matching an overload without `values`.
	 *
	 * A config that arrives as JSON cannot be typed by inference, so the application binds the schema of what it
	 * submits with `values`: the runtime parses a submission with it after the one derived from the elements, and
	 * the values type of the form is its output. Without `values`, `onSubmit` receives {@link FormValues}, still
	 * checked at runtime by {@link FormEngine.submissionSchema}. A form that is already normalized keeps its own values
	 * type, and anything else (JSON, an authoring object) gives `FormValues`, so it is not a form of a narrower type: the
	 * values type is a claim only a normalized form can make, and naming one for plain input is a type error.
	 */
	validateForm<TSchema extends StandardSchemaV1>(
		config: unknown,
		options: ValidateFormValuesOption<TSchema>,
	): NormalizedFormConfig<
		TOutputs['elements'],
		TOutputs['recipes'],
		TOutputs['actions'],
		StandardSchemaV1.InferOutput<TSchema>
	>;
	validateForm<TValues extends FormValues = FormValues>(
		config: ValuesBrand<TValues>,
		options?: ValidateFormStrictOption,
	): NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], NoInfer<TValues>>;
	validateForm(
		config: unknown,
		options?: ValidateFormStrictOption,
	): NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], FormValues>;
	validateForm(config: unknown, options?: Partial<ValidateFormValuesOption>): unknown {
		return validateFormConfig(config, this.validateOptions(options));
	}

	/**
	 * Same validation as {@link validateForm}, returned as a result instead of thrown.
	 *
	 * @returns `{ success: true, data }` with the frozen normalized form, or `{ success: false, issues }`
	 * with the problems found and the config path each is about (`['steps', 0, 'elements', 2, 'grid', 'width']`;
	 * `[]` for the whole form). The shape fits a YAML or editor integration that points an issue at a location.
	 *
	 * @remarks
	 * A malformed form envelope (its own shape, such as `steps` not being an array) stops the deeper
	 * checks and is reported alone; once it parses, element, action, grid and view issues come together.
	 *
	 * Still throws for a misuse of the API, such as a registration whose Standard Schema is async.
	 */
	safeValidateForm<TSchema extends StandardSchemaV1>(
		config: unknown,
		options: ValidateFormValuesOption<TSchema>,
	): FormValidationResult<
		NormalizedFormConfig<
			TOutputs['elements'],
			TOutputs['recipes'],
			TOutputs['actions'],
			StandardSchemaV1.InferOutput<TSchema>
		>
	>;
	safeValidateForm(
		config: unknown,
		options?: ValidateFormStrictOption,
	): FormValidationResult<
		NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], FormValues>
	>;
	safeValidateForm(config: unknown, options?: Partial<ValidateFormValuesOption>): unknown {
		return safeValidateFormConfig(config, this.validateOptions(options));
	}

	private validateOptions({ values, strict }: Partial<ValidateFormValuesOption> = {}) {
		return {
			values,
			strict,
			owner: this,
			recipes: this.recipes,
			defaultWizardRecipe: this.registries.defaultWizardRecipe,
			elements: this.elements,
			actions: this.actions,
			derivations: this.derivations,
			checkRule: (rule: { $type: string }) => this.validations.check(rule),
			axes: this.layout.axes,
			grid: this.layout.grid,
		};
	}

	/**
	 * Author a form from this engine's registered elements, recipes, and actions.
	 * Same runtime pipeline as {@link validateForm}.
	 *
	 * @remarks
	 * The result carries the values type the literal config declares ({@link ValuesOf}), which a renderer reads to
	 * type `onSubmit`, `onAction` and `defaultValues`. A config that is not a literal gives {@link FormValues}.
	 *
	 * The type is derived from the literal, not from this call's result: it is the static twin of
	 * {@link FormEngine.submissionSchema}, which `createFormRuntime` checks every submission against.
	 *
	 * On an engine with derivations, a bindable key is typed as also holding a reference only for a `$type` the
	 * config writes one on. `validateForm` cannot know what a document writes, so there every bindable key may hold one.
	 */
	defineForm<
		const TConfig extends FormAuthoringInput<TElements, TRecipes, TActions, TAppearance> & {
			/** @remarks Rejects the callbacks `FormConfig` no longer has, which an inferred generic would let through. */
			onSubmit?: never;
			onChange?: never;
		},
	>(
		config: TConfig & { view?: ExactViewConfig<TConfig['view'], TRecipes, TAppearance> } & ExactFormAppearance<
				TConfig,
				TAppearance
			>,
	): NormalizedFormConfig<
		DefinedElements<TOutputs, TConfig>,
		TOutputs['recipes'],
		TOutputs['actions'],
		ValuesOf<TConfig, TOutputs['values']>
	> {
		return this.validateForm(config) as NormalizedFormConfig<
			DefinedElements<TOutputs, TConfig>,
			TOutputs['recipes'],
			TOutputs['actions'],
			ValuesOf<TConfig, TOutputs['values']>
		>;
	}

	/**
	 * The schema of the values a submission of `config` holds, composed from the `value` its elements declare.
	 *
	 * @remarks
	 * It follows the rules the form state container submits by: dotted names nest, named containers become
	 * objects, a container of kind `array` becomes a list, a one-child row is a list of values (unless its child is a container of its own, which makes the rows objects), and the config's
	 * `payload` keys are added. A field is a required key only when it has a blocking `required` rule (not `severity: 'warning'`) and neither it, a
	 * container around it nor its step has `constraints` or `disabled`; any other key may be absent, and an
	 * optional leaf field may hold its empty value (`''` or `null`), and a list or a group its empty list or object. Keys no field declares are not part of it.
	 * `createFormRuntime` parses every submission with it, so one that does not match fails with a
	 * `valueMismatch` issue. Its `~standard.jsonSchema` `input()` and `output()` throw for a value schema that has no JSON Schema.
	 */
	submissionSchema(config: SubmissionSchemaConfig): SubmissionSchema {
		const known = this.submissionSchemas.get(config);
		if (known) return known;
		const created = createSubmissionSchema(config, { elements: this.elements, validations: this.validations });
		this.submissionSchemas.set(config, created);
		return created;
	}

	/**
	 * Validate a single element against this engine's registrations, including nested children.
	 * Use for standalone or dynamically created fields that are not already inside a normalized form.
	 * The normalized marker is applied only after this element and its children succeed.
	 *
	 * @remarks
	 * `scope.derivations` lists the ids of the derivations the element will be used with, so a bound prop or a bound
	 * `defaultValue` that reads another id is refused as `forms/unknown-derivation`, and the checks of a form that need no
	 * derivation run too (`forms/bound-without-key`, `forms/unbindable-key`); `forms/derivation-path` does not, as it needs
	 * the form that lists the derivation. Without it, a reference passes on an engine with derivations registered, as the
	 * form the element joins is not known. On an engine with none, a `defaultValue` reference is refused as
	 * `forms/unknown-derivation`, and a reference at another bindable key fails the element's own schema.
	 */
	validateElement(
		config: unknown,
		scope: { readonly derivations?: readonly string[] } = {},
	): NormalizedElementConfig<TOutputs['elements']> {
		return validateElementConfig(
			config,
			{
				elements: this.elements,
				checkRule: (rule) => this.validations.check(rule),
				axes: this.layout.axes,
				derivations: this.derivations,
			},
			scope,
		) as unknown as NormalizedElementConfig<TOutputs['elements']>;
	}

	describeRecipe($type: string): RecipeDescriptor {
		const recipe = this.recipes.get($type);
		if (!recipe) {
			throw new Error(`Unknown recipe '${$type}'. Register it with createFormEngine({ recipes: [...] }).`);
		}
		return describeRecipeFromRegistration(recipe, (r) => this.generateRecipeViewSchema(r));
	}

	describeViewCatalog(): ViewCatalog {
		const catalog = describeViewCatalogFromRecipes(this.recipes.all(), (r) => this.generateRecipeViewSchema(r));
		return supportOf(this.derivations)?.extendCatalog(catalog, this.derivations.all()) ?? catalog;
	}

	getAuthoringInstructions(): string {
		const catalog = this.describeViewCatalog();
		return getAuthoringInstructionsFromCatalog(catalog, supportOf(this.derivations)?.instructions(catalog));
	}

	/**
	 * @remarks
	 * Generated as input: authors may omit prefaulted slots and defaulted keys, so only `$type` is required.
	 *
	 * Uses the schema the export lists the recipe by, which lists each slot's declared appearance axes,
	 * so a view document gets the same autocomplete as the form config.
	 */
	private generateRecipeViewSchema(recipe: AnyRecipeRegistration): Record<string, unknown> {
		const id = SchemaMetadataCatalog.entryId(ComponentType.Recipe, recipe.$type);
		try {
			return generateZodJSONSchemaDocument(
				(this.schemaArtifacts.exportSchemas.get(id) ?? recipe.schema) as z.ZodMiniType,
				this.schemaArtifacts.metadataRegistry,
				{
					target: 'draft-2020-12',
					io: 'input',
					schemaId: id,
				},
			) as Record<string, unknown>;
		} catch (error) {
			logger.warn('Could not generate recipe view schema', {
				recipe: recipe.$type,
				error: error instanceof Error ? error.message : 'A non-Error value was thrown',
			});
			return {};
		}
	}

	/**
	 * @remarks
	 * Its converters write what {@link FormEngine.generateFormConfigSchema} writes for the same target, and take
	 * `libraryOptions: { hoist: 'repeated' }` for its `hoist` option.
	 */
	getFormConfigStandardSchema(): StandardJSONSchemaV1 {
		return this.schemaArtifacts.jsonSchema.formConfigStandardSchema;
	}

	getActionConfigStandardSchema(actionType: string): StandardJSONSchemaV1 | undefined {
		return this.schemaArtifacts.jsonSchema.actionConfigStandardSchemas[actionType];
	}

	getSchemaCatalog() {
		return this.schemaArtifacts.metadataCatalog;
	}

	/**
	 * The JSON Schema of every registration, one entry each, for a tool that takes a collection of schemas.
	 *
	 * @remarks
	 * `target` is a Standard JSON Schema name (`'draft-2020-12'`, the default, `'draft-07'`, `'draft-04'` or
	 * `'openapi-3.0'`). Any other value throws before a schema is converted, as it does for
	 * {@link FormEngine.generateFormConfigSchema} and {@link FormEngine.generateActionConfigSchema}.
	 */
	generateJSONSchemaCollection(options?: {
		target?: JSONSchemaTarget;
		uri?: (id: string) => string;
		io?: 'input' | 'output';
	}) {
		return this.schemaArtifacts.jsonSchema.generateCollection(options);
	}

	/**
	 * JSON Schema of the form config authors write, for editor autocomplete.
	 *
	 * @remarks
	 * `io` defaults to `'input'`, as it does for {@link FormEngine.generateJSONSchemaCollection} and
	 * {@link FormEngine.generateActionConfigSchema}: the export describes what authors write, and an element
	 * schema that pipes a transform has no JSON Schema for its output side, so `io: 'output'` throws for an
	 * engine that registers one.
	 *
	 * `target` is a Standard JSON Schema name: `'draft-2020-12'` (the default), `'draft-07'`, `'draft-04'` or
	 * `'openapi-3.0'`. Any other value throws before a schema is converted.
	 *
	 * The document defines each registration (`element:<type>`), the `validation-rule` union and the shared
	 * subschemas (`grid-item`, `grid-item-breakpoint`, `grid-layout`, `grid-layout-breakpoint`, `constraint`) once. `hoist: 'repeated'` also defines every other subschema it would
	 * write more than once, under a name of its content; see {@link FormConfigSchemaHoist}. Any other value throws.
	 */
	generateFormConfigSchema(options?: {
		target?: JSONSchemaTarget;
		io?: 'input' | 'output';
		hoist?: FormConfigSchemaHoist;
	}) {
		return this.schemaArtifacts.jsonSchema.generateFormConfig(options);
	}

	generateActionConfigSchema(
		actionType: string,
		options?: {
			target?: JSONSchemaTarget;
			io?: 'input' | 'output';
		},
	) {
		return this.schemaArtifacts.jsonSchema.generateActionConfig(actionType, options);
	}

	/**
	 * Return a new engine with additional registrations merged in.
	 * Duplicate `$type` values follow last-wins semantics, unless this call passes `duplicates: 'error'`, which throws
	 * `'duplicate-type'` for a new registration that repeats a `$type` of this engine or another new one.
	 *
	 * @remarks
	 * `duplicates` applies to this call only: the engine does not store the setting it was created with, so an
	 * `extend` without it replaces, whatever `createFormEngine` was given. The derivations of this engine are inherited,
	 * and `derivations` adds to them.
	 */
	extend<
		const TNewElements extends readonly ElementRegistrationConstraint[] = readonly [],
		const TNewRecipes extends readonly RecipeRegistrationConstraint[] = readonly [],
		const TNewActions extends readonly ActionRegistrationConstraint[] = readonly [],
		const TNewDerivations extends readonly DerivationRegistrationConstraint[] = readonly [],
	>(
		options?: ExtendFormEngineOptions<TNewElements, TNewRecipes, TNewActions, TNewDerivations>,
	): FormEngine<
		MaybeBoundElements<
			LastWinsMerge<TElements, MergedRegistrationMap<TNewElements>>,
			LastWinsMerge<BindingsOf<TOutputs>['keys'], MergedBindableMap<TNewElements>>,
			'derives' extends keyof BindingsOf<TOutputs> ? true : HasDerivations<TNewDerivations>
		>,
		LastWinsMerge<TRecipes, MergedRegistrationMap<TNewRecipes>>,
		LastWinsMerge<TActions, MergedActionRegistrationMap<TNewActions>>,
		EngineElementMaps<
			LastWinsMerge<BindingsOf<TOutputs>['literal'], MergedOutputMap<TNewElements>>,
			LastWinsMerge<BindingsOf<TOutputs>['keys'], MergedBindableMap<TNewElements>>,
			'derives' extends keyof BindingsOf<TOutputs> ? true : HasDerivations<TNewDerivations>
		> & {
			recipes: LastWinsMerge<TOutputs['recipes'], MergedOutputMap<TNewRecipes>>;
			actions: LastWinsMerge<TOutputs['actions'], MergedOutputMap<TNewActions>>;
			values: LastWinsMerge<TOutputs['values'], MergedValueMap<TNewElements>>;
		},
		TAppearance
	> {
		return buildFormEngine({
			elements: [...this.elements.all(), ...(options?.elements ?? [])],
			recipes: [...this.recipes.all(), ...(options?.recipes ?? [])],
			actions: [...this.actions.all(), ...(options?.actions ?? [])],
			derivations: [...this.derivations.all(), ...(options?.derivations ?? [])],
			validations: [...this.registries.validations, ...(options?.validations ?? [])],
			catalog: options?.catalog ?? this.schemaArtifacts.metadataCatalog,
			layout: this.layout,
			defaultWizardRecipe: this.registries.defaultWizardRecipe,
			formatIssue: this.registries.formatIssue,
			fetch: this.registries.baseFetch,
			csrf: this.registries.csrf,
			derivationOrigins: [...this.registries.derivationOrigins, ...(options?.derivationOrigins ?? [])],
			duplicates: options?.duplicates,
		}) as unknown as ReturnType<typeof this.extend<TNewElements, TNewRecipes, TNewActions, TNewDerivations>>;
	}
}

/**
 * Engine operations available while rendering a form.
 *
 * @remarks
 * Registration extension belongs to engine construction. Omitting it allows a
 * renderer to hold engines with different parsed output maps without widening
 * their authoring or normalized return types on the constructed engine.
 *
 * The members derivations added (`derivations`, `getDerivationOrigins` and the `derivations` of `getSummary()`) are
 * optional here, so an adapter written before them still fits; a `FormEngine` always has them.
 */
export type FormEngineRuntime<
	TElements extends Record<string, unknown> = Record<string, unknown>,
	TRecipes extends Record<string, unknown> = Record<string, unknown>,
	TActions extends Record<string, unknown> = Record<string, unknown>,
	TOutputs extends EngineOutputMaps = EngineOutputMaps,
	TAppearance extends Record<string, string> = ResolvedAppearanceAxes,
> = Omit<
	FormEngine<TElements, TRecipes, TActions, TOutputs, TAppearance>,
	'extend' | 'derivations' | 'getDerivationOrigins' | 'getSummary'
> & {
	/** The registered derivations: absent from an adapter written before derivations existed, which then has none. */
	readonly derivations?: DerivationRegistry;
	/** The origins a derivation's `fetch` may reach beside the page's: absent from such an adapter, which then allows none. */
	getDerivationOrigins?(): readonly string[];
	getSummary(): Omit<ReturnType<FormEngine['getSummary']>, 'derivations'> &
		Partial<Pick<ReturnType<FormEngine['getSummary']>, 'derivations'>>;
};

export type { EngineOutputMaps } from '../builder/types.utils.js';
