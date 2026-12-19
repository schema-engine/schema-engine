import { customElement } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiRadioGroup } from '@ecopages/radiant-ui/radio-group';
import { choiceControlOptions } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { RADIO_GROUP_ARIA_TARGET, RadioGroupHost } from './form-radio.host.js';
import { RADIO_GROUP_TAG } from './form-radio.view.js';

@customElement(RADIO_GROUP_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': RADIO_GROUP_ARIA_TARGET },
})
export class SeRadioGroup extends RadioGroupHost {
	declare readonly [JSX_PROPS]?: Partial<Pick<SeRadioGroup, 'name' | 'disabled' | 'value' | 'options'>>;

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
