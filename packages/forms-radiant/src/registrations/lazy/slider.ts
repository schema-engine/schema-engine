import { SliderElementContract, type ElementBinding } from '@schema-engine/forms/default-elements';
import { FormSlider, SLIDER_TAG } from '../../elements/inputs/form-slider.view.js';
import { lazyRender } from '../../lib/lazy-element.js';
import { loadWidgets } from './load-widgets.js';

/** The lazy registration of the Slider: the widget loads with the others, as one chunk, on first use. */
export const lazySlider = () =>
	({
		...SliderElementContract,
		render: lazyRender(SLIDER_TAG, loadWidgets, FormSlider),
	}) satisfies ElementBinding<typeof SliderElementContract>;
