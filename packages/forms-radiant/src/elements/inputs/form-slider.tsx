import { bindTo, customElement, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiSlider } from '@ecopages/radiant-ui/slider';
import { ControlHost, registerHostControl } from '../../lib/control-host.js';
import { SLIDER_TAG } from './form-slider.view.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
const ARIA_TARGET = '[data-thumb="value"]';

/**
 * @remarks
 * `value` is the number of the one thumb, while `rui-slider` holds a list of numbers. It is `undefined` until
 * the form or the user writes one, and the control shows its default meanwhile.
 */
@customElement(SLIDER_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ARIA_TARGET },
})
export class SeSlider extends ControlHost<number | undefined, number[]> {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeSlider, 'name' | 'disabled' | 'readOnly' | 'value' | 'min' | 'max' | 'step' | 'orientation'>
	>;

	/** The field's context, painted onto the `ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@prop({ type: Number, defaultValue: undefined }) value: number | undefined = undefined;
	@prop({ type: Number, defaultValue: 0 }) min = 0;
	@prop({ type: Number, defaultValue: 100 }) max = 100;
	@prop({ type: Number, defaultValue: 1 }) step = 1;
	@prop({ type: String }) orientation: 'horizontal' | 'vertical' = 'horizontal';
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;

	protected get controlTag(): string {
		return 'rui-slider';
	}

	protected override toControl(value: number | undefined): number[] {
		return typeof value === 'number' ? [value] : [];
	}

	protected override fromControl(held: unknown): number | undefined {
		const thumb = Array.isArray(held) ? held[0] : held;
		return typeof thumb === 'number' ? thumb : undefined;
	}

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
