import {
	NumberElementContract,
	type ElementBinding,
	type NumberFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormNumber, NUMBER_TAG } from '../../elements/inputs/form-number.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the Number: the widget loads with the others, as one chunk, on first use. */
export const lazyNumber = () =>
	({
		...NumberElementContract,
		render: lazyRender<NumberFieldConfig & { ownDisabled?: boolean }>(NUMBER_TAG, loadWidgets, FormNumber),
	}) satisfies ElementBinding<typeof NumberElementContract>;
