import type { JsxRenderable } from '@ecopages/jsx';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import type { LayoutTheme } from '@schema-engine/layout';

/**
 * A layout theme's stylesheet, `<style data-se-theme-css="<id>">`, as every form renders it.
 *
 * @remarks
 * Render it once in a page whose forms set `themeStyle={false}`, after the stylesheet that holds the page's `@layer`
 * order statement, since the first stylesheet to name the theme's cascade layer places it.
 */
export function LayoutThemeStyle({ layout }: { layout: LayoutTheme }): JsxRenderable {
	return jsx('style', { 'data-se-theme-css': layout.id, children: layout.css });
}
