import { customElement } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import {
	RuiEmbeddedTagGroup,
	RuiListbox,
	RuiSelect,
	RuiSelectClear,
	RuiSelectControl,
	RuiSelectListbox,
	RuiSelectToggle,
	RuiSelectTrigger,
	RuiSelectValue,
} from '@ecopages/radiant-ui/select';
import { choiceControlOptions } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { SELECT_ARIA_TARGET, SelectHost } from './form-select.host.js';
import { SELECT_TAG, selectField } from './form-select.view.js';
import type { SelectFieldProps } from './form-select.types.js';

@customElement(SELECT_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': SELECT_ARIA_TARGET },
})
export class SeSelect extends SelectHost {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeSelect, 'name' | 'disabled' | 'value' | 'options' | 'unsettled' | 'multiple' | 'placeholder'>
	>;

	protected override renderControl(): JsxRenderable {
		const selectionMode = this.multiple ? 'multiple' : 'single';
		return (
			<RuiSelect
				placeholder={this.placeholder}
				disabled={this.disabled}
				label={this.messages?.options}
				selectionMode={selectionMode}
				value={this.toControl(this.value)}
			>
				<RuiSelectControl>
					<RuiSelectTrigger disabled={this.disabled}>
						<RuiSelectValue>
							{this.multiple ? (
								<RuiEmbeddedTagGroup
									tags={this.chosenChips()}
									label={this.messages?.selectedOptions}
									removeLabel={this.messages?.removeOption}
								/>
							) : null}
						</RuiSelectValue>
					</RuiSelectTrigger>
					<RuiSelectClear disabled={this.disabled} aria={{ label: this.messages?.clearSelection }} />
					<RuiSelectToggle disabled={this.disabled} aria={{ label: this.messages?.showOptions }} />
				</RuiSelectControl>
				<RuiSelectListbox>
					<RuiListbox embedded selectionMode={selectionMode} options={choiceControlOptions(this.options)} />
				</RuiSelectListbox>
			</RuiSelect>
		);
	}
}

registerHostControl(SELECT_TAG, { mode: 'wraps' });

export function FormSelect(config: SelectFieldProps) {
	return selectField(SELECT_TAG, config);
}

declare global {
	interface HTMLElementTagNameMap {
		[SELECT_TAG]: SeSelect;
	}
}
