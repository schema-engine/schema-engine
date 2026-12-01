/** @jsxImportSource react */
import type { ReactElement } from 'react';
import {
	GridLayoutConfigSchema,
	areaTemplateIssues,
	getAppearanceAttributes,
	gridElement,
} from '@schema-engine/layout';
import { formatIssuePath } from '@schema-engine/registry';
import { placementOf, type Page } from './page';
import { theme } from './theme';

/**
 * Lays a page out: a container that carries the grid, and one item for each region.
 *
 * @remarks
 * A host does three things: it puts the grid and item classes and the theme id on its elements, writes the custom
 * properties that place them, and adds `theme.css` to the page once. `gridElement` writes the first two for each
 * element. The grid is checked first: the schema checks the names, and `areaTemplateIssues` checks what CSS would
 * drop, a template whose rows differ in length or whose area is not a rectangle. Either throws here and not as a
 * layout that silently breaks.
 */
export function renderPage(page: Page): ReactElement {
	const grid = GridLayoutConfigSchema.safeParse(page.grid);
	const issues = grid.success ? areaTemplateIssues(grid.data) : grid.error.issues;
	if (!grid.success || issues.length > 0) {
		throw new Error(issues.map((issue) => `${formatIssuePath(issue.path)}: ${issue.message}`).join('\n'));
	}
	const items = page.regions.map((region) => ({ grid: placementOf(region) }));
	const container = gridElement(theme, 'grid', { grid: grid.data, elements: items });
	return (
		<div
			className={container.className}
			{...container.attributes}
			{...getAppearanceAttributes(page.appearance)}
			style={container.style}
		>
			{page.regions.map((region, index) => {
				const Tag = region.tag;
				const item = gridElement(theme, 'item', { grid: items[index]!.grid });
				return (
					<Tag
						key={region.area}
						className={item.className}
						{...item.attributes}
						{...getAppearanceAttributes(region.appearance)}
						style={item.style}
						dangerouslySetInnerHTML={{ __html: region.html }}
					/>
				);
			})}
		</div>
	);
}
