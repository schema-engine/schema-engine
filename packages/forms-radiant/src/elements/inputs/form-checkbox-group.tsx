import { customElement } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiCheckboxGroup } from '@ecopages/radiant-ui/checkbox-group';
import { choiceControlOptions } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { CHECKBOX_GROUP_ARIA_TARGET, CheckboxGroupHost } from './form-checkbox-group.host.js';
import { CHECKBOX_GROUP_TAG } from './form-checkbox-group.view.js';

@customElement(CHECKBOX_GROUP_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': CHECKBOX_GROUP_ARIA_TARGET },
})
export class SeCheckboxGroup extends CheckboxGroupHost {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeCheckboxGroup, 'name' | 'disabled' | 'value' | 'options' | 'unsettled' | 'orientation'>
	>;

	protected override renderControl(): JsxRenderable {
		return (
			<RuiCheckboxGroup
				name={this.name}
				orientation={this.orientation}
				disabled={this.disabled}
				options={choiceControlOptions(this.options)}
				value={this.toControl(this.value)}
			/>
		);
	}
}

registerHostControl(CHECKBOX_GROUP_TAG, { mode: 'wraps' });

export { FormCheckboxGroup } from './form-checkbox-group.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[CHECKBOX_GROUP_TAG]: SeCheckboxGroup;
	}
}
