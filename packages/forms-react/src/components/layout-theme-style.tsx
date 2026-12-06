import type { LayoutTheme } from '@schema-engine/layout';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

/** The ids of the layout themes whose stylesheet an ancestor has rendered. */
const RenderedThemeSheets = createContext<ReadonlySet<string>>(new Set());

export interface LayoutThemeStyleProps {
	/** The theme whose stylesheet to render, such as `engine.getLayout()`. */
	layout: LayoutTheme;
	/** Rendered after the stylesheet: a form among them on the same theme renders none of its own. */
	children?: ReactNode;
}

/**
 * Renders a layout theme's stylesheet once, in place, for every form inside it on that theme.
 *
 * @remarks
 * Rendered in place with no `precedence`, as `FormRenderer` renders its own copy: React hoists a `precedence`
 * stylesheet to the start of the head, which names the theme's cascade layer before the host's `@layer` order
 * statement and puts it below the host's reset layer. So place it after that statement, such as at the start of the
 * body. It renders no stylesheet of its own when an ancestor already rendered the same theme's. Which forms skip their copy
 * follows from the tree alone, so the server markup and the hydrated tree agree whatever the render order.
 */
export function LayoutThemeStyle({ layout, children }: LayoutThemeStyleProps) {
	const rendered = useContext(RenderedThemeSheets);
	const owns = !rendered.has(layout.id);
	const inside = useMemo(() => (owns ? new Set([...rendered, layout.id]) : rendered), [owns, rendered, layout.id]);
	return (
		<>
			{owns && <style data-se-theme-css={layout.id}>{layout.css}</style>}
			<RenderedThemeSheets.Provider value={inside}>{children}</RenderedThemeSheets.Provider>
		</>
	);
}
