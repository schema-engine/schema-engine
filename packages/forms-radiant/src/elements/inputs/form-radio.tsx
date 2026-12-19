import { bindTo, customElement, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiRadioGroup } from '@ecopages/radiant-ui/radio-group';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { findChoiceOption } from '@schema-engine/forms';
import { choiceControlOptions, choiceKeys } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { RADIO_GROUP_TAG } from './form-radio.view.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
const ARIA_TARGET = '[data-radio-group-root]';

/**
 * @remarks
 * `value` is the chosen option's own value, while `rui-radio-group` holds its text. The group announces a
 * choice through its radio inputs.
 */
@customElement(RADIO_GROUP_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ARIA_TARGET },
})
export class SeRadioGroup extends ChoiceHost<string> {
	declare readonly [JSX_PROPS]?: Partial<Pick<SeRadioGroup, 'name' | 'disabled' | 'value' | 'options'>>;

	/** The field's context, painted onto the `ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	protected get controlTag(): string {
		return 'rui-radio-group';
	}

	protected override isValueEvent(target: Element): boolean {
		return target.localName === 'input' && this.control?.contains(target) === true;
	}

	protected override toControl(value: ChoiceValue): string {
		return choiceKeys(value)[0] ?? '';
	}

	protected override fromControl(held: unknown): ChoiceValue {
		const key = choiceKeys(held)[0];
		return key === undefined ? '' : (findChoiceOption(this.options, key)?.value ?? key);
	}

	protected override renderControl(): JsxRenderable {
		return (
			<RuiRadioGroup
				name={this.name}
				options={choiceControlOptions(this.options).map((option) => ({
					...option,
					disabled: option.disabled || this.disabled,
				}))}
				value={this.toControl(this.value)}
			/>
		);
	}
}

registerHostControl(RADIO_GROUP_TAG, { mode: 'wraps' });

export { FormRadio } from './form-radio.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[RADIO_GROUP_TAG]: SeRadioGroup;
	}
}
