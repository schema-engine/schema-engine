import {
	RadioElementContract,
	type ElementBinding,
	type RadioFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormRadio, RADIO_GROUP_TAG } from '../../elements/inputs/form-radio.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the Radio: the widget loads with the others, as one chunk, on first use. */
export const lazyRadio = () =>
	({
		...RadioElementContract,
		render: lazyRender<RadioFieldConfig & { ownDisabled?: boolean }>(RADIO_GROUP_TAG, loadWidgets, FormRadio),
	}) satisfies ElementBinding<typeof RadioElementContract>;
