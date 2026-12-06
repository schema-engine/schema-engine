import { createContext } from 'react';
import type { AppearanceSelection } from '@schema-engine/layout';

/**
 * What a field host takes from the element `FormElement` is rendering.
 *
 * @remarks
 * Field hosts (`FieldGroupRoot`, `useFieldHost`) read it through `useFieldAppearanceAttributes` and
 * `useFieldClassName` (`useFieldHost` reads `className` alone, since it writes the item classes itself), so a registry component does not thread `appearance` or `className` into its
 * host by hand. A nested element's own `FormElement` provides its own value, so a container's
 * appearance and class never reach its children's hosts.
 */
export interface FieldHostConfig {
	appearance?: AppearanceSelection;
	className?: string;
	/**
	 * The classes `gridElement` gives the element beyond `se-grid-item`, such as those that hide it where its `grid`
	 * sets `hidden`.
	 *
	 * @remarks
	 * `FieldGroupRoot` writes the grid custom properties from the field's `containerStyles` and has no `grid` config
	 * of its own, so these classes reach it here, through `useFieldClassName`.
	 */
	itemClassName?: string;
}

export const FieldHostContext = createContext<FieldHostConfig | undefined>(undefined);
