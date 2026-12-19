import { customElement } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiSlider } from '@ecopages/radiant-ui/slider';
import { registerHostControl } from '../../lib/control-host.js';
import { SLIDER_ARIA_TARGET, SliderHost } from './form-slider.host.js';
import { SLIDER_TAG } from './form-slider.view.js';

@customElement(SLIDER_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': SLIDER_ARIA_TARGET },
})
export class SeSlider extends SliderHost {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeSlider, 'name' | 'disabled' | 'readOnly' | 'value' | 'min' | 'max' | 'step' | 'orientation'>
	>;

	protected override renderControl(): JsxRenderable {
		return (
			<RuiSlider
				name={this.name}
				min={this.min}
				max={this.max}
				step={this.step}
				orientation={this.orientation}
				disabled={this.disabled}
				prop:readOnly={this.readOnly}
				showValue
				value={this.toControl(this.value)}
			/>
		);
	}
}

registerHostControl(SLIDER_TAG, { mode: 'wraps' });

export { FormSlider } from './form-slider.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[SLIDER_TAG]: SeSlider;
	}
}
