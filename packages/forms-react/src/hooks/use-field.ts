import type React from 'react';
import { useContext } from 'react';
import { getAppearanceAttributes, gridElement, type ElementGridConfig } from '@schema-engine/layout';
import { FieldHostContext } from '../contexts/field-constraint-context.js';
import { useLayoutTheme } from './use-form-context.js';

export interface FieldHostProps {
	className: string;
	'data-se-theme': string;
	style: React.CSSProperties;
	[appearanceAttribute: `data-se-${string}`]: string;
}

/**
 * `data-se-<axis>` attributes for the element `FormElement` is rendering.
 *
 * @remarks
 * Spread onto the field's host element. `FieldGroupRoot` and {@link useFieldHost} already do; call it
 * for a host built by hand. Empty outside a `FormElement` or for an element with no appearance.
 */
export function useFieldAppearanceAttributes(): Record<string, string> {
	return getAppearanceAttributes(useContext(FieldHostContext)?.appearance);
}

/**
 * The classes the field host of the element `FormElement` is rendering takes from it: the grid classes beyond
 * `se-grid-item` (those that hide it where its `grid` sets `hidden`), then its authored `className`.
 *
 * @remarks `FieldGroupRoot` already applies it, and {@link useFieldHost} applies the same grid classes from the
 * `grid` it is given. The host is the element that carries the field's `style` and `data-se-*` attributes, in both
 * renderers. A host built by hand on `containerStyles` applies it too, or a field its config hides at a breakpoint
 * stays visible there.
 */
export function useFieldClassName(): string | undefined {
	const host = useContext(FieldHostContext);
	return [host?.itemClassName, host?.className].filter(Boolean).join(' ') || undefined;
}

/**
 * Host attributes that put an element on the form grid.
 *
 * @remarks
 * Any element can sit on the grid, not only inputs. `useFormField`
 * returns the grid variables as `containerStyles` for fields bound to a config; a content or decoration element that
 * renders its own container calls this directly and spreads the result:
 *
 * ```tsx
 * <div {...useFieldHost(config.grid, config.style)}>…</div>
 * ```
 *
 * Without it an element ignores its `grid` config entirely — placement and
 * `marginBlockStart`/`marginBlockEnd` alike — because the generated stylesheet
 * matches on `.se-grid-item` scoped by the owning engine's theme id.
 */
export function useFieldHost(grid?: ElementGridConfig, style?: React.CSSProperties): FieldHostProps {
	const item = gridElement(useLayoutTheme(), 'item', { grid });
	const appearance = useFieldAppearanceAttributes();
	const className = useContext(FieldHostContext)?.className;

	return {
		className: ['se-form-field', item.className, className].filter(Boolean).join(' '),
		...item.attributes,
		style: { ...item.style, ...style },
		...appearance,
	};
}

/**
 * Combines handlers from props with controller handlers
 *
 * @deprecated For a field's `onChange`, pass yours as the `onChange` option of
 * `useFormField(config, { controlled: true, onChange })`: the handler it returns calls both, and neither while the field
 * is read-only or disabled, which this one does not check.
 */
export function combineHandlers<T>(controllerHandler: (value: T) => void, propsHandler?: (value: T) => void) {
	return (value: T) => {
		controllerHandler(value);
		propsHandler?.(value);
	};
}
