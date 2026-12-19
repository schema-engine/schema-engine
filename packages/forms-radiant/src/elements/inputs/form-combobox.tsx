import { bindTo, customElement, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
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
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { findChoiceOption } from '@schema-engine/forms';
import { choiceControlOptions, choiceKeys } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { COMBOBOX_TAG } from './form-combobox.view.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
const ARIA_TARGET = '[data-combobox-input]';

/**
 * @remarks
 * `value` is the option's own value, or a list of them with `multiple`, while `rui-combobox` holds the text of
 * the chosen options' values as a list. The text typed to filter the options is not the value and leaves the
 * host untouched.
 */
@customElement(COMBOBOX_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ARIA_TARGET },
})
export class SeCombobox extends ChoiceHost<string[]> {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<
			SeCombobox,
			'name' | 'disabled' | 'readOnly' | 'value' | 'options' | 'unsettled' | 'multiple' | 'placeholder'
		>
	>;

	/** The field's context, painted onto the `ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@prop({ type: Boolean, defaultValue: false }) multiple = false;
	@prop({ type: String }) placeholder = '';
	/** Printed on the text input, so it takes no typing before the scripts load; `se-field` refuses the picks. */
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;

	protected get controlTag(): string {
		return 'rui-combobox';
	}

	protected override toControl(value: ChoiceValue): string[] {
		return choiceKeys(value);
	}

	protected override fromControl(held: unknown): ChoiceValue {
		return this.chosen(held, this.multiple);
	}

	/**
	 * The text the input shows for a single choice: the chosen option's label.
	 *
	 * @remarks
	 * `rui-combobox` writes that label into its input only once it upgrades, so the host prints it too, and a server
	 * render shows the chosen option before the scripts load. A list of choices shows chips, not text.
	 */
	private chosenText(): string | undefined {
		if (this.multiple) return undefined;
		const [key] = this.toControl(this.value);
		return key === undefined ? undefined : findChoiceOption(this.options, key)?.label;
	}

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
