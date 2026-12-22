import {
	ComboboxElementContract,
	type ElementBinding,
	type ComboboxFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormCombobox, COMBOBOX_TAG } from '../../elements/inputs/form-combobox.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the Combobox: the widget loads with the others, as one chunk, on first use. */
export const lazyCombobox = () =>
	({
		...ComboboxElementContract,
		render: lazyRender<ComboboxFieldConfig & { ownDisabled?: boolean }>(COMBOBOX_TAG, loadWidgets, FormCombobox),
	}) satisfies ElementBinding<typeof ComboboxElementContract>;
