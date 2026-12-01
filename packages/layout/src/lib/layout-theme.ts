import {
	assertAxisNotReserved,
	compileAppearance,
	getAppearanceCss,
	type AnyAxisRegistration,
	type AppearanceTokenOverrides,
	type AxisRegistry,
	type CompiledAppearance,
	type ResolvedAppearanceAxes,
	type builtInAxes,
} from './appearance.js';
import {
	canonicalGridTheme,
	getGridThemeCss,
	resolveGridTheme,
	type GridThemeOptions,
	type NormalizedGridTheme,
} from './grid-styles.js';

/** What an author writes: the grid vocabulary and the appearance vocabulary of one theme. */
export interface LayoutThemeOptions<
	TAppearance extends readonly AnyAxisRegistration[] = readonly AnyAxisRegistration[],
> {
	/** Breakpoint thresholds, gap tokens and the default minimum column width. */
	readonly grid?: GridThemeOptions;
	/**
	 * The axes a document picks values on, built with `defineAxis`. Defaults to {@link builtInAxes}.
	 *
	 * @remarks
	 * A later axis with the same `$type` replaces the earlier one, so `[...builtInAxes, myAxis]` adds
	 * an axis and overrides a built-in one. A list without the built-ins has none of them.
	 */
	readonly appearance?: TAppearance;
	/**
	 * Token values the theme sets on an axis value, keyed by axis name and then value name, such as
	 * `{ size: { compact: { '--se-space': '0.375rem' } } }`.
	 *
	 * @remarks
	 * They compile into the theme's own stylesheet under the same scope as the axis tokens, after them, so a
	 * theme retunes a token without redefining the axis, and the stylesheet needs no selector written by hand.
	 * Every axis and value must exist in the theme, every token must be one the overridden value itself declares (not a CSS hook
	 * such as `--se-space-compact`, nor a token only another value declares: a nested theme picking this value would
	 * inherit it), each a type error and a throw, and the values follow the rules of
	 * {@link defineAxis}. The token overrides are part of the theme's identity, so themes that differ only in them have
	 * different ids.
	 */
	readonly tokens?: AppearanceTokenOverrides<TAppearance>;
}

/** Inputs to {@link createLayoutTheme} that come from the domain rather than the author. */
export interface LayoutThemeCompilerOptions {
	/**
	 * Suffixes of the `data-se-*` attributes the domain's renderers already write, which an axis cannot reuse.
	 *
	 * @remarks
	 * `getAppearanceAttributes` spreads after a renderer's own attributes on the same elements, so
	 * an axis named like one would overwrite it. Each domain lists its own, so this package hard-codes none.
	 */
	readonly reservedNames?: readonly string[];
}

/**
 * A compiled layout theme: the grid vocabulary and the appearance vocabulary, with one id and one
 * stylesheet.
 *
 * @remarks
 * Produced once by {@link createLayoutTheme}, frozen, and safe to share between consumers: engines
 * built on the same theme carry the same `data-se-theme` and the same stylesheet content.
 * A renderer puts `id` on the elements the stylesheet should reach, as `data-se-theme`, and
 * emits `css` for each form it renders: React hoists equal stylesheets to one element, while
 * Radiant inlines an identical copy per form, by design.
 */
export interface LayoutTheme<TAxes extends Record<string, string> = Record<string, string>> {
	/** Identity of the whole theme; the value of `data-se-theme` and the scope of every rule in `css`. */
	readonly id: string;
	/** The resolved grid vocabulary. */
	readonly grid: NormalizedGridTheme;
	/** Appearance axis name to its closed value list. */
	readonly axes: Readonly<{ [A in keyof TAxes]: readonly TAxes[A][] }>;
	/** The theme's axes as registrations: values, tokens, default and metadata. */
	readonly appearance: AxisRegistry;
	/** The stylesheet for grid and appearance together, scoped by `[data-se-theme="<id>"]`. */
	readonly css: string;
}

/** What an engine accepts as its `layout` option: a compiled theme, or options to compile one. */
export type LayoutInput = LayoutTheme | LayoutThemeOptions;

/**
 * Axis-to-value-union map a layout input gives an engine, for typed authoring.
 *
 * @remarks A compiled theme carries its axes; inline options give the built-in axes extended by `appearance`.
 */
export type LayoutAxes<TLayout> = TLayout extends { readonly axes: infer TAxes }
	? { [A in keyof TAxes]: TAxes[A] extends readonly (infer V extends string)[] ? V : never }
	: TLayout extends { readonly appearance: infer TAppearance extends readonly AnyAxisRegistration[] }
		? ResolvedAppearanceAxes<TAppearance>
		: ResolvedAppearanceAxes;

/**
 * The brand every compiled theme carries, a non-enumerable property keyed by a registry symbol.
 *
 * @remarks
 * The key comes from `Symbol.for`, so a theme from a second copy of this module (a duplicate
 * install, or a page and a form bundled apart) is still recognised, and a theme keeps its id and
 * axes wherever it is passed. The property is non-enumerable and symbol-keyed, so a spread copy
 * and a JSON copy lose it: a copy is not a theme. A theme holds the axis registry, whose functions
 * a structured clone cannot copy, so `structuredClone(theme)` throws a `DataCloneError`.
 */
const LAYOUT_THEME_BRAND = Symbol.for('@schema-engine/layout/theme');

/**
 * Whether a value is a theme made by {@link createLayoutTheme}, as opposed to options for one.
 *
 * @remarks A copy of a theme is not one: only the object the compiler returned carries the brand.
 */
export function isLayoutTheme(value: unknown): value is LayoutTheme {
	return typeof value === 'object' && value !== null && Reflect.get(value, LAYOUT_THEME_BRAND) === true;
}

/**
 * The one hash behind a theme id: djb2 over the serialized theme, in base 36.
 *
 * @remarks A theme id is only ever minted by {@link createLayoutTheme}.
 */
function hashThemeId(serialized: string): string {
	let hash = 5381;
	for (let index = 0; index < serialized.length; index += 1) {
		hash = ((hash << 5) + hash + serialized.charCodeAt(index)) | 0;
	}
	return `l${(hash >>> 0).toString(36)}`;
}

function canonicalAppearance(appearance: CompiledAppearance) {
	return appearance.registry.all().map((axis) => [axis.$type, axis.default, Object.entries(axis.values)]);
}

function canonicalTokenOverrides({ tokenOverrides }: CompiledAppearance) {
	return tokenOverrides.length === 0
		? undefined
		: tokenOverrides.map(({ axis, value, tokens }) => [axis, value, Object.entries(tokens)]);
}

/**
 * Compiles a grid vocabulary and an appearance vocabulary into one frozen theme.
 *
 * @remarks
 * The single construction boundary: one id, one stylesheet, one `data-se-theme` attribute. Options
 * that describe the same theme give the same id, whatever the key order of the grid's responsive
 * entries, so engines built from equal options share a stylesheet.
 *
 * Throws on a grid or axis that is invalid, and on an appearance axis named in
 * `reservedNames`: each domain lists the `data-se-*` attributes its renderers already write, so
 * this package hard-codes none.
 */
export function createLayoutTheme<const TAppearance extends readonly AnyAxisRegistration[] = typeof builtInAxes>(
	options?: LayoutThemeOptions<TAppearance>,
	compiler: LayoutThemeCompilerOptions = {},
): LayoutTheme<ResolvedAppearanceAxes<TAppearance>> {
	const grid = resolveGridTheme(options?.grid);
	const appearance = compileAppearance(options?.appearance, compiler, options?.tokens);
	const id = hashThemeId(
		JSON.stringify({
			grid: canonicalGridTheme(grid),
			appearance: canonicalAppearance(appearance),
			tokens: canonicalTokenOverrides(appearance),
		}),
	);
	const css = [getGridThemeCss(grid, id), getAppearanceCss(appearance, id)].filter(Boolean).join('\n');
	const theme = { id, grid, axes: appearance.axes, appearance: appearance.registry, css };
	Object.defineProperty(theme, LAYOUT_THEME_BRAND, { value: true, enumerable: false });
	Object.freeze(theme);
	return theme as unknown as LayoutTheme<ResolvedAppearanceAxes<TAppearance>>;
}

let cachedDefaultLayoutTheme: LayoutTheme<ResolvedAppearanceAxes> | undefined;

/** Frozen library-default theme; shared by engines built without a `layout` option. */
export function getDefaultLayoutTheme(): LayoutTheme<ResolvedAppearanceAxes> {
	cachedDefaultLayoutTheme ??= createLayoutTheme();
	return cachedDefaultLayoutTheme;
}

/**
 * Throws when a compiled theme declares an appearance axis a domain reserves.
 *
 * @remarks
 * {@link createLayoutTheme} checks `reservedNames` as it compiles, but a theme compiled elsewhere
 * (or for another domain) reaches an engine without that check, so the engine runs this on it.
 */
export function assertAxesNotReserved(theme: LayoutTheme, reservedNames: readonly string[]): void {
	const reserved = new Set(reservedNames);
	for (const axis of Object.keys(theme.axes)) assertAxisNotReserved(axis, reserved);
}
