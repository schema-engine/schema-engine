import { MaskedInputElementContract, type ElementBinding } from '@schema-engine/forms/default-elements';
import { FormMaskedInput, MASKED_INPUT_TAG } from '../../elements/inputs/form-masked-input.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the MaskedInput: the widget loads with the others, as one chunk, on first use. */
export const lazyMaskedInput = () =>
	({
		...MaskedInputElementContract,
		render: lazyRender(MASKED_INPUT_TAG, loadWidgets, FormMaskedInput),
	}) satisfies ElementBinding<typeof MaskedInputElementContract>;
