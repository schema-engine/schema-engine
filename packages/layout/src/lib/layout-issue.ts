/**
 * The params of each layout issue code: the offending data a host words the issue from.
 *
 * @remarks
 * The codes and their params are stable; the English `message` may be reworded. A `slot` is the breakpoint the issue
 * is about (`default`, `sm`, `md`, ...).
 *
 * - `layout/subgrid-placement`: a subgrid sets `key`, a placement it cannot take.
 * - `layout/span-placement`: `span` and `key` set the same slot's column.
 * - `layout/span-auto-columns`: a numeric `span` in a grid whose `columns` are `'auto'`.
 * - `layout/undeclared-tracks`: `columns: 'tracks'` under a theme that declares no `grid.tracks`.
 * - `layout/ragged-area-row`: an areas template's `row` (counted from 1) has `cells` cells and row 1 `expected`.
 * - `layout/area-not-rectangular`: an area of a template does not fill a rectangle.
 * - `layout/unknown-area`: an item claims an area the template does not draw; `areas` are the ones it draws.
 * - `layout/unclaimed-area`: no item claims an area the template draws.
 * - `layout/appearance-not-object`: an authored `appearance` is not an object.
 * - `layout/unknown-axis`: an axis the theme does not declare; `declared` are the ones it does.
 * - `layout/unsupported-axis`: an axis the owner does not support; `supported` are the ones it does.
 * - `layout/axis-value`: a value that is not one of the axis's `values`.
 * - `layout/view-not-object`: a recipe view that is not an object.
 * - `layout/view-type`: a recipe view whose `$type` is not the recipe's, `expected`.
 * - `layout/view-missing-type`: a recipe's view schema returned an output without `$type`.
 * - `layout/unknown-view-key`: a view key the recipe does not declare; `slots` are the ones it does.
 * - `layout/grid-line-zero`: a grid line number of 0. It is a Zod `custom` issue of the grid schema, so the code
 *   is in the issue's `params`, as `params.code`.
 */
export interface LayoutIssueParams {
	'layout/subgrid-placement': { key: string; slot: string };
	'layout/span-placement': { key: string; slot: string };
	'layout/span-auto-columns': { slot: string };
	'layout/undeclared-tracks': { slot: string };
	'layout/ragged-area-row': { slot: string; row: number; cells: number; expected: number };
	'layout/area-not-rectangular': { slot: string; area: string };
	'layout/unknown-area': { slot: string; area: string; areas: string[] };
	'layout/unclaimed-area': { slot: string; area: string };
	'layout/appearance-not-object': Record<string, never>;
	'layout/unknown-axis': { axis: string; declared: string[] };
	'layout/unsupported-axis': { axis: string; supported: string[] };
	'layout/axis-value': { axis: string; value: unknown; values: readonly string[] };
	'layout/view-not-object': Record<string, never>;
	'layout/view-type': { expected: string };
	'layout/view-missing-type': { recipe: string };
	'layout/unknown-view-key': { recipe: string; key: string; slots: readonly string[] };
	'layout/grid-line-zero': Record<string, never>;
}

export type LayoutIssueCode = keyof LayoutIssueParams;

/**
 * One problem a layout check found, shaped like a Standard Schema issue, with a stable `code` and its `params`.
 *
 * @remarks
 * `path` is relative to the thing that was checked (an authored `appearance`, a recipe view), so the
 * domain prefixes the location of that thing in its own document. The message does not repeat the
 * path. `params` narrows by `code`.
 */
export type LayoutIssue = {
	[Code in LayoutIssueCode]: {
		readonly message: string;
		readonly path: ReadonlyArray<PropertyKey>;
		readonly code: Code;
		readonly params: LayoutIssueParams[Code];
	};
}[LayoutIssueCode];

/**
 * A layout issue with its code and params.
 *
 * @remarks The cast restores what TypeScript cannot relate for a generic key of a union of mapped members: `code`
 * and `params` are typed together by the signature.
 */
export function layoutIssue<Code extends LayoutIssueCode>(
	path: ReadonlyArray<PropertyKey>,
	message: string,
	code: Code,
	params: LayoutIssueParams[Code],
): LayoutIssue {
	return { path, message, code, params } as LayoutIssue;
}
