import { getDefaultLayoutTheme, gridElement, type ElementGridConfig, type LayoutTheme } from '@schema-engine/layout';
import { resolveFormEngine } from '../contexts/resolve-form-engine.js';

type HostStyle = Record<string, string | number | undefined>;

/**
 * The grid classes, the owning theme id and the placement variables of a field host element.
 *
 * @param theme The layout theme that owns the field; else the theme of the engine rendering this field, else the
 * library default for hosts rendered outside any engine.
 *
 * @remarks
 * Single theme resolver for the Radiant renderer. Callers put `className` beside their own classes and set
 * `data-se-theme={themeId}` so the engine's generated field rules match. Both, and the style under the host's
 * own, are those of `gridElement(theme, 'item')`.
 */
export function mergeFieldGridHost(
	grid?: ElementGridConfig,
	style?: HostStyle,
	theme?: LayoutTheme,
): { className: string; themeId: string; style: HostStyle } {
	const item = gridElement(theme ?? resolveFormEngine()?.getLayout() ?? getDefaultLayoutTheme(), 'item', { grid });
	return { className: item.className, themeId: item.attributes['data-se-theme'], style: { ...item.style, ...style } };
}
