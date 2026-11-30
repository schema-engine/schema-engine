import type React from 'react';
import { gridElement } from '@schema-engine/layout';
import { useLayoutTheme } from '../../hooks/use-form-context.js';

/**
 * Wraps one grid in the element a `query: 'container'` layout theme measures its breakpoints against.
 *
 * @remarks
 * Renders only its children when the engine's theme queries the viewport, so the markup of a media
 * theme is unchanged. The step grid uses it directly; the grid of a container element gets it
 * through `ChildGrid`. The theme comes from the engine context, with the library default outside a
 * `FormEngineProvider`.
 */
export function GridContainer({ children }: { children: React.ReactNode }) {
	const layout = useLayoutTheme();
	if (layout.grid.query !== 'container') return <>{children}</>;
	const container = gridElement(layout, 'container');
	return (
		<div className={container.className} {...container.attributes}>
			{children}
		</div>
	);
}
