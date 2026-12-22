import {
	CheckboxGroupElementContract,
	type ElementBinding,
	type CheckboxGroupFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormCheckboxGroup, CHECKBOX_GROUP_TAG } from '../../elements/inputs/form-checkbox-group.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the CheckboxGroup: the widget loads with the others, as one chunk, on first use. */
export const lazyCheckboxGroup = () =>
	({
		...CheckboxGroupElementContract,
		render: lazyRender<CheckboxGroupFieldConfig & { ownDisabled?: boolean }>(
			CHECKBOX_GROUP_TAG,
			loadWidgets,
			FormCheckboxGroup,
		),
	}) satisfies ElementBinding<typeof CheckboxGroupElementContract>;
