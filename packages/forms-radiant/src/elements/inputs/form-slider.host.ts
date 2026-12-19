import { bindTo, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { createNumericRange } from '@ecopages/radiant-ui/helpers';
import { ControlHost, controlHostOptions } from '../../lib/control-host.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
export const SLIDER_ARIA_TARGET = '[data-thumb="value"]';

export const SLIDER_HOST_OPTIONS = controlHostOptions(SLIDER_ARIA_TARGET, 'rui-slider');

/** Where `rui-slider` places the thumb of a slider with no value, before it applies the bounds and the step. */
const EMPTY_SLIDER_POSITION = 50;

/**
 * @remarks
 * `value` is the number of the one thumb, while `rui-slider` holds a list of numbers. It is `undefined` until
 * the form or the user writes one, and the thumb shows `EMPTY_SLIDER_POSITION`, within the bounds and on a step, meanwhile.
 */
export abstract class SliderHost extends ControlHost<number | undefined, number[]> {
	/** The field's context, painted onto the `SLIDER_ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(SLIDER_ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@prop({ type: Number, defaultValue: undefined }) value: number | undefined = undefined;
	@prop({ type: Number, defaultValue: 0 }) min = 0;
	@prop({ type: Number, defaultValue: 100 }) max = 100;
	@prop({ type: Number, defaultValue: 1 }) step = 1;
	@prop({ type: String }) orientation: 'horizontal' | 'vertical' = 'horizontal';
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;

	/**
	 * @remarks
	 * The number the thumb shows, which `rui-slider` writes back into its own `value`: a server renders the control with
	 * it, and an upgraded control is compared with it (see `ControlHost`).
	 */
	protected override toControl(value: number | undefined): number[] {
		const range = createNumericRange(this.min, this.max, this.step);
		return [range.clamp(typeof value === 'number' ? value : EMPTY_SLIDER_POSITION)];
	}

	protected override fromControl(held: unknown): number | undefined {
		const thumb = Array.isArray(held) ? held[0] : held;
		return typeof thumb === 'number' ? thumb : undefined;
	}
}
