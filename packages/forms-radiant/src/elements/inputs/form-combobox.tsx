import { customElement } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiAutocomplete, RuiAutocompleteCollection, RuiAutocompleteEmpty } from '@ecopages/radiant-ui/autocomplete';
import {
	RuiCombobox,
	RuiComboboxClear,
	RuiComboboxControl,
	RuiComboboxInput,
	RuiComboboxListbox,
	RuiComboboxTrigger,
	RuiComboboxValue,
	RuiEmbeddedTagGroup,
	RuiListbox,
} from '@ecopages/radiant-ui/combobox';
import { choiceControlOptions } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { COMBOBOX_ARIA_TARGET, ComboboxHost } from './form-combobox.host.js';
import { COMBOBOX_TAG } from './form-combobox.view.js';

@customElement(COMBOBOX_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': COMBOBOX_ARIA_TARGET },
})
export class SeCombobox extends ComboboxHost {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<
			SeCombobox,
			'name' | 'disabled' | 'readOnly' | 'value' | 'options' | 'unsettled' | 'multiple' | 'placeholder'
		>
	>;

	protected override renderControl(): JsxRenderable {
		const selectionMode = this.multiple ? 'multiple' : 'single';
		return (
			<RuiCombobox
				placeholder={this.placeholder}
				disabled={this.disabled}
				label={this.messages?.suggestions}
				selectionMode={selectionMode}
				value={this.toControl(this.value)}
			>
				<RuiComboboxControl>
					{this.multiple ? (
						<RuiComboboxValue>
							<RuiEmbeddedTagGroup
								tags={this.chosenChips()}
								label={this.messages?.selectedOptions}
								removeLabel={this.messages?.removeOption}
							/>
						</RuiComboboxValue>
					) : null}
					<RuiComboboxInput
						placeholder={this.placeholder}
						disabled={this.disabled}
						readonly={this.readOnly}
						value={this.chosenText()}
					/>
					<RuiComboboxClear disabled={this.disabled} aria={{ label: this.messages?.clearSelection }} />
					<RuiComboboxTrigger disabled={this.disabled} aria={{ label: this.messages?.showSuggestions }} />
				</RuiComboboxControl>
				<RuiComboboxListbox>
					<RuiAutocomplete>
						<RuiAutocompleteCollection>
							<RuiListbox
								embedded
								selectionMode={selectionMode}
								options={choiceControlOptions(this.options)}
							/>
							<RuiAutocompleteEmpty>
								{this.messages?.noResults ?? 'No results found.'}
							</RuiAutocompleteEmpty>
						</RuiAutocompleteCollection>
					</RuiAutocomplete>
				</RuiComboboxListbox>
			</RuiCombobox>
		);
	}
}

registerHostControl(COMBOBOX_TAG, { mode: 'wraps' });

export { FormCombobox } from './form-combobox.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[COMBOBOX_TAG]: SeCombobox;
	}
}
