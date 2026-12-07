import {
	createRegistry,
	type BaseRegistration,
	type ReadOnlyRegistry,
	type RegistrationMetadata,
} from '@schema-engine/registry';
import * as z from 'zod/mini';
import { layoutIssue, type LayoutIssue } from './layout-issue.js';
import type { LayoutTheme, LayoutThemeCompilerOptions } from './layout-theme.js';

/**
 * Appearance axes a document picks values on and renderers emit as data attributes.
 *
 * @remarks
 * An axis is one independent dimension of appearance, with two to five named values. Each value
 * stands for a set of semantic CSS tokens, which components read; components never read an axis
 * value. The theme declares the axes ({@link defineAxis}, stored in a registry), a registration
 * declares which axes it responds to, and a document picks values that pass down.
 *
 * A domain checks the pick against the vocabulary and the owner's declared axes
 * ({@link checkAppearance}), merges it with the pick it inherits ({@link mergeAppearance}), and a
 * renderer emits the result as `data-se-<axis>="<value>"` ({@link getAppearanceAttributes}).
 * Walking the document tree to inherit picks belongs to the domain, because only it knows the
 * tree's shape.
 *
 * Compile once, where the theme is built ({@link createLayoutTheme} does, with the grid). Token rules are
 * emitted inside `:where()`, so they add no specificity and an author's `className` always wins; they
 * are scoped to the theme by `data-se-theme` and the nearest theme above an element wins, so two themes
 * with different tokens cannot overwrite each other ({@link getAppearanceCss} has the details).
 */

/** Custom properties a value stands for, keyed `--name`. */
export type AppearanceTokens = Readonly<Record<`--${string}`, string | number>>;

/** A pick of one value per axis. */
export type AppearanceSelection = Readonly<Record<string, string>>;

/**
 * An appearance axis, stored in a registry like every other registration.
 *
 * @typeParam TTokens - The tokens each value declares, by value name. {@link defineAxis} infers them, so a theme's
 * `tokens` can set only those; the default allows any custom property on every value.
 *
 * @remarks
 * `schema` is a Standard Schema that accepts exactly the value names, which satisfies the
 * registry's build check and is what a catalog or JSON Schema export lists. {@link defineAxis}
 * produces it.
 */
export interface AxisRegistration<
	TName extends string = string,
	TValue extends string = string,
	TTokens extends Readonly<Record<TValue, `--${string}`>> = Readonly<Record<TValue, `--${string}`>>,
> extends BaseRegistration<unknown, RegistrationMetadata> {
	readonly $type: TName;
	/** Each value name and the semantic tokens it stands for. */
	readonly values: { readonly [V in TValue]: Readonly<Record<TTokens[V], string | number>> };
	/**
	 * The value that stands for no pick.
	 *
	 * @remarks
	 * A component's own CSS fallbacks are the look of this value, so a document that picks it looks
	 * like one that picks nothing. To make that true under an inherited pick, a default value that
	 * leaves the tokens to the component sets them to `initial`: a custom property set to `initial`
	 * makes `var(--token, fallback)` use its fallback, so a step that picks `default` inside a
	 * `compact` form undoes the compact tokens.
	 */
	readonly default: TValue;
}

/** Any axis registration, whatever its name and values. */
export type AnyAxisRegistration = AxisRegistration;

/** A registry of axes, as {@link createLayoutTheme} builds it. */
export type AxisRegistry = ReadOnlyRegistry<AnyAxisRegistration>;

/** Input to {@link defineAxis}. */
export interface AxisDefinition<TName extends string, TValues extends Readonly<Record<string, AppearanceTokens>>> {
	/** The axis name, which becomes the `data-se-<axis>` attribute and the key of a pick. */
	readonly $type: TName;
	/** Each value name and the semantic tokens it stands for. Two to five values. */
	readonly values: TValues;
	/** One of the value names. */
	readonly default: keyof TValues & string;
	readonly metadata: RegistrationMetadata;
}

const AXIS_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const VALUE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const UNSAFE_TOKEN_VALUE = /[{};<]|\/\*/;
const MIN_AXIS_VALUES = 2;
const MAX_AXIS_VALUES = 5;

/**
 * Throws when an axis name is one a domain reserves.
 *
 * @remarks The one place the message lives, shared by the compiler and by {@link assertAxesNotReserved}.
 */
export function assertAxisNotReserved(axisName: string, reserved: ReadonlySet<string>): void {
	if (reserved.has(axisName)) {
		throw new Error(`Invalid appearance axis name '${axisName}': data-se-${axisName} is reserved by the renderer.`);
	}
}

/**
 * Throws when a token is not a custom property or its value could end the declaration it is written in.
 *
 * @remarks Shared by the tokens of an axis value and the token overrides a theme adds to one.
 */
function assertValidTokens(owner: string, tokens: AppearanceTokens): void {
	for (const [token, tokenValue] of Object.entries(tokens)) {
		if (!token.startsWith('--') || token.length < 3) {
			throw new Error(
				`Invalid appearance token '${token}' on '${owner}': tokens are CSS custom properties and start with '--'.`,
			);
		}
		if (UNSAFE_TOKEN_VALUE.test(String(tokenValue))) {
			throw new Error(`Invalid appearance token value for '${token}' on '${owner}'.`);
		}
	}
}

/**
 * Throws when an axis is not a usable one: a bad name, fewer than two or more than five values, a
 * value that would break a selector, a token that is not a custom property, or a `default` that is
 * not a value.
 *
 * @remarks
 * Axis names become `data-se-<axis>` attribute names and values go into attribute selectors, so
 * both are restricted to plain identifiers. {@link defineAxis} and the compiler both run this, so an
 * object that did not come from `defineAxis` is held to the same rules.
 */
function assertValidAxis(axis: AnyAxisRegistration): void {
	const name = axis.$type;
	if (!AXIS_NAME.test(name)) {
		throw new Error(
			`Invalid appearance axis name '${name}': use lowercase letters, digits and hyphens, starting with a letter.`,
		);
	}
	const entries = Object.entries(axis.values);
	if (entries.length < MIN_AXIS_VALUES || entries.length > MAX_AXIS_VALUES) {
		throw new Error(
			`Invalid appearance axis '${name}': an axis has ${MIN_AXIS_VALUES} to ${MAX_AXIS_VALUES} values, found ${entries.length}. A raw value is a token override, not an axis value.`,
		);
	}
	if (!Object.hasOwn(axis.values, axis.default)) {
		throw new Error(
			`Invalid appearance axis '${name}': default '${axis.default}' is not one of its values (${entries.map(([value]) => value).join(', ')}).`,
		);
	}
	for (const [value, tokens] of entries) {
		if (!VALUE_NAME.test(value)) {
			throw new Error(
				`Invalid appearance value '${value}' on axis '${name}': use letters, digits, hyphens and underscores.`,
			);
		}
		assertValidTokens(`${name}.${value}`, tokens);
	}
}

/** The tokens each value of an axis declares, by value name. */
type TokenNames<TValues extends Readonly<Record<string, AppearanceTokens>>> = {
	readonly [V in keyof TValues & string]: keyof TValues[V] & `--${string}`;
};

/**
 * Defines an appearance axis: one independent dimension of appearance with a small closed set of
 * named values.
 *
 * @remarks
 * Each value stands for a set of semantic CSS custom properties (`--se-space`, `--se-shadow`) that
 * components read; components never read the axis value. A token names a role, not a component, so
 * it means the same on every component that reads it. A value that sets a token to `initial`
 * hands it back to the component's own fallback. Appearance only: structure is slot config or the grid.
 *
 * The axis carries a Standard Schema that accepts exactly its value names. Throws on an axis with
 * a name that is not a lowercase identifier, fewer than 2 or more than 5 values, a value name that
 * would break a selector, a token that is not a custom property or has an unsafe value, or a
 * `default` that is not one of the values.
 */
export function defineAxis<
	const TName extends string,
	const TValues extends Readonly<Record<string, AppearanceTokens>>,
>(definition: AxisDefinition<TName, TValues>): AxisRegistration<TName, keyof TValues & string, TokenNames<TValues>> {
	const axis: AxisRegistration<TName, keyof TValues & string, TokenNames<TValues>> = {
		$type: definition.$type,
		values: definition.values,
		default: definition.default,
		metadata: definition.metadata,
		schema: z
			.enum(Object.keys(definition.values) as [string, ...string[]])
			.check(z.describe(definition.metadata.description ?? definition.metadata.name)),
	};
	assertValidAxis(axis);
	return Object.freeze(axis);
}

const sizeAxis = defineAxis({
	$type: 'size',
	metadata: {
		name: 'Size',
		description: 'How much room components take: spacing, type size, control height and readable width.',
	},
	default: 'default',
	values: {
		compact: {
			'--se-space': 'var(--se-space-compact, var(--se-renderer-space-compact, 1rem))',
			'--se-font-size': '0.875rem',
			'--se-measure': '24rem',
			'--se-control-height':
				'var(--se-control-height-compact, var(--se-renderer-control-height-compact, 1.75rem))',
		},
		default: {
			'--se-space': 'initial',
			'--se-font-size': 'initial',
			'--se-measure': 'initial',
			'--se-control-height': 'initial',
		},
		comfortable: {
			'--se-space': 'var(--se-space-comfortable, var(--se-renderer-space-comfortable, 2rem))',
			'--se-font-size': '1.0625rem',
			'--se-measure': '32rem',
			'--se-control-height':
				'var(--se-control-height-comfortable, var(--se-renderer-control-height-comfortable, 2.25rem))',
		},
	},
});

const surfaceAxis = defineAxis({
	$type: 'surface',
	metadata: {
		name: 'Surface',
		description: 'How a container sets itself apart: border, shadow and background.',
	},
	default: 'elevated',
	values: {
		flat: {
			'--se-border-width': '0',
			'--se-shadow': 'none',
			'--se-surface-background': 'initial',
		},
		outlined: {
			'--se-border-width': '1px',
			'--se-shadow': 'none',
			'--se-surface-background': 'initial',
		},
		elevated: {
			'--se-border-width': 'initial',
			'--se-shadow': 'initial',
			'--se-surface-background': 'initial',
		},
	},
});

/**
 * The axes every layout theme starts from: `size` (compact, default, comfortable) and `surface`
 * (flat, outlined, elevated).
 *
 * @remarks
 * The tokens are renderer-neutral and name no host theme; `size` reads hooks an author sets (`--se-space-compact`,
 * `--se-control-height-compact` and their `comfortable` twins), then the `--se-renderer-*` twin of each, which a renderer sets from its theme, then a neutral value. `size.default` and the background of
 * `surface.elevated` are `initial`, which hands the token back to the component's own fallback, so
 * a renderer's fallbacks, which it maps to its host theme, stay in force and `size: default`
 * looks like no pick, also inside a `compact` form. Override an axis by listing another
 * with the same `$type` after these: `createLayoutTheme({ appearance: [...builtInAxes, mine] })`.
 */
export const builtInAxes = [sizeAxis, surfaceAxis] as const;

/** The value names of an axis registration. */
type AxisValueNames<TAxis> = TAxis extends AxisRegistration<string, infer V> ? V : never;

type Flatten<T> = { [K in keyof T]: T[K] & string };

type AxesOfTuple<TAxes extends readonly AnyAxisRegistration[]> = TAxes extends readonly [
	...infer Rest extends readonly AnyAxisRegistration[],
	infer Last extends AnyAxisRegistration,
]
	? Omit<AxesOfTuple<Rest>, Last['$type']> & { [K in Last['$type']]: AxisValueNames<Last> }
	: unknown;

/**
 * Axis-to-value-union map of a theme: the axes a host lists in `appearance`, the last of a name winning.
 *
 * @remarks Typed authoring narrows a pick to these literals. `TAxes` should be a const-inferred list;
 * a list that is not a tuple, or a member typed as a plain `AnyAxisRegistration` (name `string`),
 * widens to any axis name and any value.
 */
export type ResolvedAppearanceAxes<TAxes extends readonly AnyAxisRegistration[] = typeof builtInAxes> =
	number extends TAxes['length'] ? Record<string, string> : Flatten<AxesOfTuple<TAxes>>;

/** Built-in axes and their values, as literal types, for typed authoring. */
export type BuiltInAppearanceAxes = ResolvedAppearanceAxes;

/** The axes an element or a recipe slot declares it supports. */
export type AppearanceAxisList = readonly string[];

/** The axes each slot of a recipe supports, keyed by slot name. */
export type SlotAppearanceAxes<TSlot extends PropertyKey = string> = { [K in TSlot]?: AppearanceAxisList };

/** Authoring shape of a pick: any declared axis, restricted to its values. */
export type AppearanceInput<TAxes extends Record<string, string>> = { readonly [A in keyof TAxes]?: TAxes[A] };

type TokensOfTuple<TAxes extends readonly AnyAxisRegistration[]> = TAxes extends readonly [
	...infer Rest extends readonly AnyAxisRegistration[],
	infer Last extends AnyAxisRegistration,
]
	? Omit<TokensOfTuple<Rest>, Last['$type']> & { [K in Last['$type']]: TokenNames<Last['values']> }
	: unknown;

/** Axis to value to token names of a theme, the last axis of a name winning, as {@link ResolvedAppearanceAxes} reads it. */
type ResolvedAppearanceTokens<TAxes extends readonly AnyAxisRegistration[]> = number extends TAxes['length']
	? Record<string, Record<string, `--${string}`>>
	: TokensOfTuple<TAxes>;

/**
 * The tokens an override may set on a value that declares `TNames`.
 *
 * @remarks
 * Any custom property when the names are not known. A value that declares none takes no token: an empty object type
 * would accept any property, so it is a record whose every token is `never`, which an empty object still satisfies.
 */
type TokenOverride<TNames extends `--${string}`> = [TNames] extends [never]
	? { readonly [K in `--${string}`]: never }
	: `--${string}` extends TNames
		? AppearanceTokens
		: { readonly [K in TNames]?: string | number };

/**
 * Token values a theme sets on an axis value, keyed by axis name, then value name, then token.
 *
 * @typeParam TAxes - The axes of the theme, as {@link createLayoutTheme} takes them. A list that is not a tuple, the
 * default, allows any axis, value and custom property.
 *
 * @remarks
 * Typed by the axes of the theme, so a misspelled axis or value, or a token the overridden value does not declare, is a
 * type error, and {@link compileAppearance} throws for each at runtime too, for data that comes untyped. Each token must
 * be one the overridden value itself declares: a theme sets those on every element it picks that value on, so a theme
 * nested below another redeclares them and isolates them, while any other property would reach the nested theme
 * through inheritance. A value that should isolate a token declares it, and the default value sets it to `initial`.
 */
export type AppearanceTokenOverrides<TAxes extends readonly AnyAxisRegistration[] = readonly AnyAxisRegistration[]> =
	TokenOverrides<ResolvedAppearanceTokens<TAxes>>;

type TokenOverrides<TTokens> = {
	readonly [A in keyof TTokens]?: {
		readonly [V in keyof TTokens[A]]?: TokenOverride<TTokens[A][V] & `--${string}`>;
	};
};

/** The token overrides of a theme, in the order of its axes and their values. */
export type CompiledTokenOverrides = readonly Readonly<{ axis: string; value: string; tokens: AppearanceTokens }>[];

/** A theme's compiled appearance vocabulary. */
export interface CompiledAppearance {
	/** The axes, last registration of a `$type` winning, in first-registration order. */
	readonly registry: AxisRegistry;
	/** Axis name to its closed value list. */
	readonly axes: Readonly<Record<string, readonly string[]>>;
	/** The token overrides the theme sets on axis values, after the tokens of the axes. */
	readonly tokenOverrides: CompiledTokenOverrides;
}

/**
 * The token rules of a compiled appearance, scoped to the layout theme with the given id.
 *
 * @remarks
 * Every rule sits inside `:where()`, so it adds no specificity and an author's class always wins.
 * Every grid and item carries `data-se-theme`, so a form of theme B inside a grid item of theme A
 * has both themes above it; the nearest theme's rule must be the one that matches, whatever the
 * order of the stylesheets. Empty when no value declares tokens. The token overrides of the theme follow the
 * tokens of the axes in both sets, so they win at the same specificity. Two sets of rules say so:
 *
 * 1. Plain rules, which match an element that carries the theme and the pick together, or a
 * descendant of the theme's root with no element of another theme between. They need only
 * `:where()` and complex selectors in `:not()`, so they hold in server-rendered output in every
 * browser the renderers support. They cannot say "no other theme between" for a theme re-entered
 * below another theme (A in B in A): its descendants match no plain rule, so they inherit the
 * custom properties of the nearest element that did.
 * 2. `@scope` rules, emitted after the plain ones in one block: the theme's roots down to the nearest
 * element of another theme. A browser without `@scope` drops the block and keeps the plain rules;
 * one with it is exact, A in B in A included. About 1.1 KB per theme with the built-in axes.
 *
 * The `@scope` rules change one cascade detail: within a layer, scope proximity outranks source order,
 * and an unscoped rule is the farthest from any root. A zero-specificity author rule such as `:where(.x)`
 * in the theme's own layer therefore loses to a token rule in a browser with `@scope`; an unlayered rule,
 * or one in a later layer, wins whatever its specificity.
 */
export function getAppearanceCss(appearance: CompiledAppearance, themeId: string): string {
	const plain: string[] = [];
	const scoped: string[] = [];
	const scope = `[data-se-theme="${themeId}"]`;
	const foreign = `[data-se-theme]:not(${scope})`;
	const addRule = (axis: string, value: string, tokens: AppearanceTokens): void => {
		const declarations = Object.entries(tokens).map(([token, tokenValue]) => `${token}:${tokenValue};`);
		if (declarations.length === 0) return;
		const block = `{${declarations.join('')}}`;
		const match = `[data-se-${axis}="${value}"]`;
		const descendant = `${scope} ${match}:not(${foreign},${scope} ${foreign} *)`;
		plain.push(`:where(${scope}${match},${descendant})${block}`);
		scoped.push(`:where(:scope${match},${match})${block}`);
	};
	for (const axis of appearance.registry.all()) {
		for (const [value, tokens] of Object.entries(axis.values)) addRule(axis.$type, value, tokens);
	}
	for (const { axis, value, tokens } of appearance.tokenOverrides) addRule(axis, value, tokens);
	if (scoped.length === 0) return '';
	return [...plain, `@scope (${scope}) to (${foreign}){${scoped.join('')}}`].join('\n');
}

/**
 * Compiles a list of axes into the theme's appearance vocabulary.
 *
 * @param axes - The axes of the theme; defaults to {@link builtInAxes}. A later axis with the same
 * `$type` replaces the earlier one, so `[...builtInAxes, mine]` overrides.
 *
 * @remarks
 * Stores the axes with `createRegistry`, so each needs a Standard Schema, and holds every winner to
 * the rules {@link defineAxis} states. Throws on an invalid axis and on one named in `reservedNames`.
 *
 * The token overrides are held to the same token rules and must name an axis of the theme, one of its values and tokens
 * of that value (a token the value itself declares).
 * They compile in the order of the axes, their values and the token names (by code unit, never by the
 * runtime's locale), whatever order the author wrote them in, so equal overrides give an equal stylesheet and id.
 */
export function compileAppearance(
	axes: readonly AnyAxisRegistration[] = builtInAxes,
	compiler: LayoutThemeCompilerOptions = {},
	overrides: AppearanceTokenOverrides = {},
): CompiledAppearance {
	const registry = createRegistry<AnyAxisRegistration>('Axis', axes);
	const reserved = new Set(compiler.reservedNames);
	for (const axis of registry.all()) {
		assertValidAxis(axis);
		assertAxisNotReserved(axis.$type, reserved);
	}
	return Object.freeze({
		registry,
		axes: Object.freeze(
			Object.fromEntries(registry.all().map((axis) => [axis.$type, Object.freeze(Object.keys(axis.values))])),
		),
		tokenOverrides: compileTokenOverrides(registry, overrides),
	});
}

/**
 * The entry an author wrote under `key`, never one inherited from `Object.prototype`.
 *
 * @remarks Axis and value names are data, and `constructor`, `toString` or `name` are valid ones.
 */
function ownEntry<T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
	return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

function compileTokenOverrides(registry: AxisRegistry, overrides: AppearanceTokenOverrides): CompiledTokenOverrides {
	for (const [axisName, values] of Object.entries(overrides)) {
		const axis = registry.get(axisName);
		if (!axis) {
			throw new Error(
				`Unknown appearance axis '${axisName}' in tokens. Declared axes: ${registry.keys().join(', ')}.`,
			);
		}
		for (const [value, tokens] of Object.entries(values ?? {})) {
			if (!Object.hasOwn(axis.values, value)) {
				throw new Error(
					`'${value}' is not a value of axis '${axisName}' in tokens. Allowed: ${Object.keys(axis.values).join(', ')}.`,
				);
			}
			assertValidTokens(`${axisName}.${value}`, tokens ?? {});
			const valueTokens = Object.keys(axis.values[value] ?? {});
			for (const token of Object.keys(tokens ?? {})) {
				if (!valueTokens.includes(token)) {
					throw new Error(
						`'${token}' on '${axisName}.${value}' is not a token of '${axisName}.${value}'. Tokens: ${valueTokens.join(', ') || '(none)'}.`,
					);
				}
			}
		}
	}
	return Object.freeze(
		registry.all().flatMap((axis) =>
			Object.keys(axis.values).flatMap((value) => {
				const tokens = ownEntry(ownEntry(overrides, axis.$type), value);
				return tokens
					? [
							Object.freeze({
								axis: axis.$type,
								value,
								tokens: Object.freeze(
									Object.fromEntries(
										Object.entries(tokens).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
									),
								),
							}),
						]
					: [];
			}),
		),
	);
}

/**
 * The `data-se-<axis>` attributes for a resolved selection.
 *
 * @remarks A renderer spreads this on every element that carries a pick.
 */
export function getAppearanceAttributes(appearance: AppearanceSelection | undefined): Record<string, string> {
	const attributes: Record<string, string> = {};
	for (const [axis, value] of Object.entries(appearance ?? {})) attributes[`data-se-${axis}`] = value;
	return attributes;
}

/**
 * A child's picks laid over the picks it inherits: the child's value wins per axis.
 *
 * @remarks Pure merge; checking that the child's axes are valid is {@link checkAppearance}'s job.
 */
export function mergeAppearance(
	inherited: AppearanceSelection | undefined,
	own: AppearanceSelection | undefined,
): Record<string, string> {
	return { ...inherited, ...own };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks an authored pick against the vocabulary and, when given, the axes its owner supports.
 *
 * @param subject Names the owner in a message, for example `Element 'fieldSet'`.
 * @param supported The axes the owner declares; an owner that declares none passes `[]`. Omit it for an owner that accepts every axis.
 * @returns One issue per problem, with a path relative to the authored pick (`['appearance', axis]`), and the valid picks.
 */
export function checkAppearance(
	authored: unknown,
	options: { axes: LayoutTheme['axes']; subject: string; supported?: readonly string[] },
): { issues: LayoutIssue[]; appearance: Record<string, string> } {
	const issues: LayoutIssue[] = [];
	const appearance: Record<string, string> = {};
	if (authored === undefined) return { issues, appearance };
	if (!isRecord(authored)) {
		return {
			issues: [
				layoutIssue(
					['appearance'],
					'Expected an object of axis names to values.',
					'layout/appearance-not-object',
					{},
				),
			],
			appearance,
		};
	}
	const declared = Object.keys(options.axes);
	for (const [axis, value] of Object.entries(authored)) {
		const values = Object.hasOwn(options.axes, axis) ? options.axes[axis] : undefined;
		if (!values) {
			issues.push(
				layoutIssue(
					['appearance', axis],
					`Unknown axis '${axis}'. Declared axes: ${declared.join(', ')}.`,
					'layout/unknown-axis',
					{ axis, declared },
				),
			);
			continue;
		}
		if (options.supported !== undefined && !options.supported.includes(axis)) {
			const supported = options.supported.length > 0 ? options.supported.join(', ') : '(none)';
			issues.push(
				layoutIssue(
					['appearance', axis],
					`${options.subject} does not support the axis '${axis}'. Supported axes: ${supported}.`,
					'layout/unsupported-axis',
					{ axis, supported: [...options.supported] },
				),
			);
			continue;
		}
		if (typeof value !== 'string') {
			issues.push(
				layoutIssue(['appearance', axis], `Expected one of ${values.join(', ')}.`, 'layout/axis-value', {
					axis,
					value,
					values,
				}),
			);
			continue;
		}
		if (!values.includes(value)) {
			issues.push(
				layoutIssue(
					['appearance', axis],
					`'${value}' is not a value of '${axis}'. Allowed: ${values.join(', ')}.`,
					'layout/axis-value',
					{ axis, value, values },
				),
			);
			continue;
		}
		appearance[axis] = value;
	}
	return { issues, appearance };
}

/** Keeps the axes an owner supports. An owner that declares none keeps none. */
export function pickSupportedAppearance(
	selection: AppearanceSelection,
	supported: readonly string[] | undefined,
): Record<string, string> {
	const picked: Record<string, string> = {};
	for (const axis of supported ?? []) {
		const value = selection[axis];
		if (value !== undefined) picked[axis] = value;
	}
	return picked;
}
