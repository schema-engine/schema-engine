import type { ElementGridConfig, GridLayoutConfig } from '../schemas/grid.js';
import type { DeepReadonly } from './deep-readonly.js';
import {
	GRID_CLASS,
	GRID_CONTAINER_CLASS,
	GRID_ITEM_CLASS,
	GRID_SUBGRID_CLASS,
	getGridVariables,
	gridHideClass,
	itemVariables,
	type CssVariables,
} from './grid-styles.js';
import { cascadeValues, elementHiddenSlots } from './grid-placement.js';
import type { LayoutTheme } from './layout-theme.js';

/**
 * What a renderer puts on an element that takes part in a grid, as the layout theme's stylesheet reads it.
 *
 * @remarks
 * `className` holds only the neutral classes of the layout; a renderer adds its own beside it. `style` is the
 * custom properties as a record that fits a React `style` and a plain `style` object, and `styleText` the same
 * as the text of a `style` attribute.
 */
export interface GridElement {
	/** The neutral classes the stylesheet selects, separated by spaces. */
	readonly className: string;
	/** The attributes the stylesheet selects, which is `data-se-theme` with the theme's id. */
	readonly attributes: { readonly 'data-se-theme': string };
	/** Only the values the config authored; an element without a `grid` config has none. */
	readonly style: CssVariables;
	/** {@link style} written as declarations, for a `style` attribute: see {@link cssVariablesToText}. */
	readonly styleText: string;
}

/** What the `grid` role reads: the config of the grid and the elements it places. */
export interface GridRoleConfig {
	/** The grid's own layout config; a grid without one has the theme's defaults. */
	readonly grid?: DeepReadonly<GridLayoutConfig> | undefined;
	/** The elements the grid places; only named widths need them, and a grid that places none may omit them. */
	readonly elements?: readonly unknown[] | undefined;
	readonly subgrid?: false | undefined;
}

/** What the `grid` role reads for a grid that lays its children on the tracks of the grid around it. */
export interface SubgridRoleConfig {
	/** Marks the grid with {@link GRID_SUBGRID_CLASS}. It has no tracks of its own, so it has no style. */
	readonly subgrid: true;
	readonly grid?: undefined;
	readonly elements?: undefined;
}

/** What the `item` and `item-container` roles read: the element's own `grid` config. */
export interface ItemRoleConfig {
	readonly grid?: ElementGridConfig | undefined;
	/**
	 * Leaves out the block margins of `grid`, for a box that only places an element whose own host takes `grid` as
	 * well: margins on both would add up. Defaults to `false`.
	 *
	 * @deprecated Give the host `display: contents` and `GRID_CONTENTS_CLASS` instead, so the element it holds is the
	 * only grid box. It is removed in a later breaking release.
	 */
	readonly placementOnly?: boolean | undefined;
}

/**
 * The one writer of the classes, `data-se-theme` and inline custom properties that put an element on a grid.
 *
 * @param theme The theme whose stylesheet the element is read by.
 * @param role What the element is to the grid:
 * - `container`: the element a `query: 'container'` theme measures its breakpoints against, around one grid.
 *   Its `className` and attributes are all it has; a media theme has no rule for it.
 * - `grid`: a grid, with the custom properties its `grid` config and `elements` give. With `subgrid: true`, a
 *   grid that lays its children on the tracks of the grid around it, with no custom properties of its own.
 * - `item`: an element a grid places, with the custom properties of its `grid` config. An element that sets
 *   `grid.subgrid` also takes {@link GRID_SUBGRID_CLASS}, which its chain to the inner grid needs, and one that
 *   sets `hidden` takes a class for each slot the cascade of `hidden` hides it at (`se-grid-hide-<slot>`).
 * - `item-container`: an item that is also the container its own grid is measured against, so a card placed in a
 *   grid can hold a grid that follows the card's width. It carries both classes on one element.
 *
 * @remarks
 * A renderer writes `className`, `attributes` and `style` (or `styleText`) on the element and adds its own
 * classes and styles beside them, so the markup of every renderer and of a plain DOM host is the same. An item and
 * the grid it contains must be different elements, so a grid that sits in a card is placed by an `item-container`
 * and holds its own `grid` element.
 */
export function gridElement(theme: LayoutTheme, role: 'container'): GridElement;
export function gridElement(theme: LayoutTheme, role: 'grid', config?: GridRoleConfig | SubgridRoleConfig): GridElement;
export function gridElement(theme: LayoutTheme, role: 'item' | 'item-container', config?: ItemRoleConfig): GridElement;
export function gridElement(
	theme: LayoutTheme,
	role: 'container' | 'grid' | 'item' | 'item-container',
	config: GridRoleConfig | SubgridRoleConfig | ItemRoleConfig = {},
): GridElement {
	const attributes = { 'data-se-theme': theme.id } as const;
	const make = (classes: readonly string[], style: CssVariables = {}): GridElement => ({
		className: classes.join(' '),
		attributes,
		style,
		styleText: cssVariablesToText(style),
	});
	if (role === 'container') return make([GRID_CONTAINER_CLASS]);
	if (role === 'grid') {
		const { grid, elements, subgrid } = config as GridRoleConfig | SubgridRoleConfig;
		if (subgrid) return make([GRID_CLASS, GRID_SUBGRID_CLASS]);
		return make([GRID_CLASS], getGridVariables(grid, theme.grid, elements));
	}
	const { grid, placementOnly = false } = config as ItemRoleConfig;
	const classes = [GRID_ITEM_CLASS];
	if (role === 'item-container') classes.push(GRID_CONTAINER_CLASS);
	if (grid?.subgrid === true) classes.push(GRID_SUBGRID_CLASS);
	for (const { slot, value } of cascadeValues(elementHiddenSlots({ grid }))) {
		if (value) classes.push(gridHideClass(slot));
	}
	return make(classes, itemVariables(grid, placementOnly));
}

/**
 * Writes custom properties as the declarations of a `style` attribute: `--a:1;--b:2;`.
 *
 * @remarks
 * Skips an undefined value and does not escape anything for HTML: set the result with `style.cssText` or
 * `setAttribute`, or escape it where it is written into markup, since an authored raw length may hold a quote.
 */
export function cssVariablesToText(variables: CssVariables): string {
	return Object.entries(variables)
		.filter(([, value]) => value !== undefined)
		.map(([name, value]) => `${name}:${value};`)
		.join('');
}
