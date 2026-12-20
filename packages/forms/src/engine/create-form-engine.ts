import type { CsrfPolicy, FormFetch } from '../lib/form-fetch.js';
import type { FormIssueFormatter } from '../state-container/types.js';
import { buildFormEngine } from './build-form-engine.js';
import type {
	MergedRegistrationMap,
	MergedOutputMap,
	MergedBindableMap,
	MergedValueMap,
	EngineElementMaps,
	MaybeBoundElements,
	MergedActionRegistrationMap,
	ElementRegistrationConstraint,
	RecipeRegistrationConstraint,
	ActionRegistrationConstraint,
	DerivationRegistrationConstraint,
	ValidationRegistrationConstraint,
} from '../builder/types.utils.js';
import type { FormEngine } from './form-engine.js';
import type { SchemaMetadataCatalog } from './schema-metadata-catalog.js';
import type { LayoutAxes, LayoutInput } from '@schema-engine/layout';

export interface CreateFormEngineOptions<
	TElements extends readonly ElementRegistrationConstraint[] = readonly [],
	TRecipes extends readonly RecipeRegistrationConstraint[] = readonly [],
	TActions extends readonly ActionRegistrationConstraint[] = readonly [],
	TLayout extends LayoutInput = Record<never, never>,
	TDerivations extends readonly DerivationRegistrationConstraint[] = readonly [],
> {
	elements?: TElements;
	recipes?: TRecipes;
	actions?: TActions;
	/**
	 * Validation rules to add to the built-in ones and those the elements declare.
	 *
	 * @remarks
	 * Stored with the other validations in a read-only registry: a later registration with the same
	 * `$type` replaces an earlier one without a warning, and each `schema` must be a Standard Schema or
	 * the build throws. These come after the validations elements declare, so they win over them.
	 * {@link FormEngine.extend} inherits them. Rule configs are not typed per engine: the rule objects in
	 * a field's `rules` keep their `$type` string.
	 */
	validations?: readonly ValidationRegistrationConstraint[];
	/**
	 * The derivation kinds a form document may name in its `derivations`, each made with `defineDerivation`.
	 *
	 * @remarks
	 * Stored in a read-only registry of their own, with the `duplicates` rule of the elements, recipes and actions.
	 * {@link FormEngine.extend} inherits them. An engine with none costs nothing at run time: a form that lists
	 * `derivations` is refused by `validateForm`.
	 */
	derivations?: TDerivations;
	/**
	 * The origins, beside the page's own, that the `fetch` a derivation receives may reach.
	 *
	 * @remarks
	 * Each is an origin such as `'https://api.example.com'`, with no path; one that is not throws, when the engine has a
	 * derivation registered (an engine with none holds no derivation code and does not read the list). A derivation's
	 * request to any other origin is refused (`originRefused`), and so is a redirect to one. The document cannot name an
	 * origin. Where there is no page, on a server, only these are reachable. It does not govern the `async` validation
	 * rule. {@link FormEngine.extend} adds to it.
	 */
	derivationOrigins?: readonly string[];
	/**
	 * Extra schema metadata entries. The engine copies the catalog and writes every
	 * registration's entry over it, so an entry with a registration's id is replaced.
	 */
	catalog?: SchemaMetadataCatalog;
	/**
	 * Recipe `validateForm` writes as `view` for a multi-step form that omits one. Defaults to `'bare-controls'`.
	 *
	 * @remarks
	 * Must name a registered `wizard`-kind recipe, or the engine build throws. {@link FormEngine.extend}
	 * inherits it. Without this option and without a registered `bare-controls`, a multi-step form
	 * without `view` stays without one and `validateForm` warns.
	 */
	defaultWizardRecipe?: string;
	/**
	 * Turns an issue into the text to show: the one formatter both renderer bindings read.
	 *
	 * @remarks
	 * The engine reports what is wrong (`type`, `ruleId`, `params`) and owns no text, so the application's
	 * i18n layer supplies it here once, as `(issue, { path }) => string`. A renderer or provider may still pass
	 * its own for one form, and the issue's own `message` is the fallback. {@link FormEngine.extend} inherits it.
	 */
	formatIssue?: FormIssueFormatter;
	/**
	 * The layout theme: a compiled theme from `createLayoutTheme`, or inline `{ grid, appearance }` options.
	 *
	 * @remarks
	 * `grid` is the grid vocabulary (breakpoint thresholds, gap tokens, default min column width).
	 * `appearance` is the named axes a form picks values on, over the built-in `size`
	 * (`compact | default | comfortable`) and `surface` (`flat | outlined | elevated`); an axis lists
	 * its values by name, or maps each value to the CSS custom properties it sets. Elements and
	 * recipe slots declare which axes they support.
	 *
	 * Pass one compiled theme to several engines and they share its `data-se-theme` and stylesheet,
	 * so an embedded form matches its page. Inline options compile a theme of the engine's own, with
	 * the renderer's `data-se-*` attribute names reserved so an axis cannot reuse one.
	 * {@link FormEngine.extend} inherits it.
	 */
	layout?: TLayout;
	/**
	 * The request function every request the engine makes goes through; the global `fetch` by default.
	 *
	 * @remarks
	 * Today that is the `async` validation rule, and actions receive it as `context.fetch`. It is exposed as
	 * {@link FormEngine.fetch}, with the CSRF policy applied. {@link FormEngine.extend} inherits it.
	 */
	fetch?: FormFetch;
	/**
	 * Where a CSRF token comes from, from `csrf.fromMeta`, `csrf.fromCookie` or `csrf.custom` of `@schema-engine/forms/csrf`.
	 *
	 * @remarks
	 * Off unless set. The engine's `fetch` then adds the token as the policy's header to same-origin requests with an
	 * unsafe method, and a binding reads the policy with {@link FormEngine.getCsrf} to add a hidden input to a native
	 * post. The token is read at request time and is never part of the config, the payload or the submitted values.
	 * {@link FormEngine.extend} inherits it.
	 */
	csrf?: CsrfPolicy;
	/**
	 * What a repeated `$type` in the element, recipe, action or derivation list does: `'override'` (the default) lets a later
	 * registration replace an earlier one, and `'error'` throws a `RegistryError` with code `'duplicate-type'` that
	 * names it.
	 *
	 * @remarks
	 * Use `'error'` for a catalog where a repeat is always a mistake, such as a closed set of elements that a later
	 * module may add to but never replace. The default is what `[...defaults, custom]` needs to replace a built-in on
	 * purpose. It applies to this call only: {@link FormEngine.extend} does not inherit it and takes its own, which
	 * checks the base registrations followed by the new ones. Validation rules are not checked: they are stored by
	 * `$type` with the later one winning, whatever the option says.
	 */
	duplicates?: 'override' | 'error';
}

/**
 * Options for {@link FormEngine.extend}; layout theme and default wizard recipe are always inherited from the source engine.
 *
 * @remarks
 * `duplicates` is the exception to inheriting: it applies to this call only. With `'error'`, `extend` throws
 * `'duplicate-type'` when a new registration repeats a `$type` of the source engine or another new one; without it,
 * a new registration replaces, whatever the source engine was built with.
 */
export type ExtendFormEngineOptions<
	TElements extends readonly ElementRegistrationConstraint[] = readonly [],
	TRecipes extends readonly RecipeRegistrationConstraint[] = readonly [],
	TActions extends readonly ActionRegistrationConstraint[] = readonly [],
	TDerivations extends readonly DerivationRegistrationConstraint[] = readonly [],
> = Omit<
	CreateFormEngineOptions<TElements, TRecipes, TActions, Record<never, never>, TDerivations>,
	'layout' | 'defaultWizardRecipe' | 'formatIssue' | 'fetch' | 'csrf'
>;

/**
 * {@link FormEngine} specialization produced from registration lists.
 *
 * @template TDerives - Whether `derivations` were registered, which types each bindable key as also taking a reference
 */
export type FormEngineFromOptions<
	TElements extends readonly ElementRegistrationConstraint[],
	TRecipes extends readonly RecipeRegistrationConstraint[],
	TActions extends readonly ActionRegistrationConstraint[],
	TLayout extends LayoutInput = Record<never, never>,
	TDerives extends boolean = false,
> = FormEngine<
	MaybeBoundElements<MergedRegistrationMap<TElements>, MergedBindableMap<TElements>, TDerives>,
	MergedRegistrationMap<TRecipes>,
	MergedActionRegistrationMap<TActions>,
	EngineElementMaps<MergedOutputMap<TElements>, MergedBindableMap<TElements>, TDerives> & {
		recipes: MergedOutputMap<TRecipes>;
		actions: MergedOutputMap<TActions>;
		values: MergedValueMap<TElements>;
	},
	LayoutAxes<TLayout>
>;

/**
 * Create an immutable {@link FormEngine} from declarative registration arrays.
 *
 * Duplicate `$type` values follow last-wins semantics at runtime, unless `duplicates: 'error'` asks for an error. For typing,
 * last-wins applies to tuples and inline arrays; open `T[]` values use a union
 * of configs for the same `$type`. Spread shared barrels and append overrides:
 *
 * ```ts
 * createFormEngine({ elements: [...schemaFormRegistrations, customInput] });
 * ```
 *
 * @remarks
 * The return type states its condition inline: a named alias the package does not export would be written by file
 * path into the declarations of a function that returns this one.
 */
export function createFormEngine<
	const TElements extends readonly ElementRegistrationConstraint[] = readonly [],
	const TRecipes extends readonly RecipeRegistrationConstraint[] = readonly [],
	const TActions extends readonly ActionRegistrationConstraint[] = readonly [],
	const TLayout extends LayoutInput = Record<never, never>,
	const TDerivations extends readonly DerivationRegistrationConstraint[] = readonly [],
>(
	options?: CreateFormEngineOptions<TElements, TRecipes, TActions, TLayout, TDerivations>,
): FormEngineFromOptions<
	TElements,
	TRecipes,
	TActions,
	TLayout,
	[TDerivations[number]] extends [never] ? false : true
> {
	return buildFormEngine({
		elements: options?.elements,
		recipes: options?.recipes,
		actions: options?.actions,
		derivations: options?.derivations,
		validations: options?.validations,
		catalog: options?.catalog,
		layout: options?.layout,
		defaultWizardRecipe: options?.defaultWizardRecipe,
		formatIssue: options?.formatIssue,
		fetch: options?.fetch,
		csrf: options?.csrf,
		derivationOrigins: options?.derivationOrigins,
		duplicates: options?.duplicates,
	}) as unknown as ReturnType<typeof createFormEngine<TElements, TRecipes, TActions, TLayout, TDerivations>>;
}
