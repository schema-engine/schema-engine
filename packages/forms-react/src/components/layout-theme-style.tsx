import type { LayoutTheme } from '@schema-engine/layout';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

/** The ids of the layout themes whose stylesheet an ancestor has rendered, or that the page ships itself. */
const RenderedThemeSheets = createContext<ReadonlySet<string>>(new Set());

export interface LayoutThemeStyleProps {
	/** The theme whose stylesheet to render, such as `engine.getLayout()`. */
	layout: LayoutTheme;
	/** Rendered after the stylesheet: a form inside them on the same theme renders none of its own. */
	children?: ReactNode;
}

/**
 * The scope of a theme's stylesheet: the sheet, unless an ancestor scope covers the theme, then `children`, which the
 * scope covers.
 *
 * @param sheet - `false` renders no sheet and still covers `children`, for a form whose page ships the sheet itself.
 *
 * @remarks The tree has the same shape whatever `sheet` is, so a form that switches it keeps its state.
 */
export function ThemeSheetScope({ layout, sheet, children }: LayoutThemeStyleProps & { sheet: boolean }) {
	const covered = useContext(RenderedThemeSheets);
	const owns = !covered.has(layout.id);
	const inside = useMemo(() => (owns ? new Set(covered).add(layout.id) : covered), [owns, covered, layout.id]);
	return (
		<>
			{owns && sheet && <style data-se-theme-css={layout.id}>{layout.css}</style>}
			<RenderedThemeSheets.Provider value={inside}>{children}</RenderedThemeSheets.Provider>
		</>
	);
}

/**
 * Renders a layout theme's stylesheet once, in place, for every form inside it on that theme.
 *
 * @remarks
 * Rendered in place with no `precedence`, as `FormRenderer` renders its own copy: React hoists a `precedence`
 * stylesheet to the start of the head, which names the theme's cascade layer before the host's `@layer` order
 * statement and puts it below the host's reset layer. So place it after that statement, such as at the start of the
 * body. It renders no stylesheet of its own when an ancestor already rendered the same theme's. Which forms skip
 * their copy follows from the tree alone, so the server markup and the hydrated tree agree whatever the render order.
 */
export function LayoutThemeStyle(props: LayoutThemeStyleProps) {
	return <ThemeSheetScope {...props} sheet />;
}
