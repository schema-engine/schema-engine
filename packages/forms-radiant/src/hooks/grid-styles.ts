import { getDefaultLayoutTheme, gridElement, type ElementGridConfig, type LayoutTheme } from '@schema-engine/layout';
import { resolveFormEngine } from '../contexts/resolve-form-engine.js';

type HostStyle = Record<string, string | number | undefined>;

/**
 * Grid placement variables plus the owning theme id for a field host element.
 *
 * @param theme The layout theme that owns the field; else the theme of the engine rendering this field, else the
 * library default for hosts rendered outside any engine.
 *
 * @remarks
 * Single theme resolver for the Radiant renderer. Callers set `data-se-theme={themeId}` so the engine's
 * generated field rules match. The style is that of `gridElement(theme, 'item')` with the host's own on top.
 */
export function mergeFieldGridHost(
	grid?: ElementGridConfig,
	style?: HostStyle,
	theme?: LayoutTheme,
): { themeId: string; style: HostStyle } {
	const item = gridElement(theme ?? resolveFormEngine()?.getLayout() ?? getDefaultLayoutTheme(), 'item', { grid });
	return { themeId: item.attributes['data-se-theme'], style: { ...item.style, ...style } };
}
