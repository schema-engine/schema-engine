import type { JsxRenderable } from '@ecopages/jsx';

/**
 * The container a multiple select or combobox paints its chips into.
 *
 * @remarks
 * `rui-select` and `rui-combobox` name `[data-tag-group]` inside their value as that container, and paint and remove
 * the chips themselves. Radiant UI's `RuiTagGroup` with `embedded` stamps the same wrapper, but its module also defines
 * `rui-tag-group` and its reorder code, so importing it gives an app that only has single selects about 28 KB of
 * minified code it never runs.
 */
export function ChipContainer(): JsxRenderable {
	return <div class="rui-tag-group" data-tag-group />;
}
