import { bindTo, customElement, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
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
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { hasSettledOptions } from '@schema-engine/forms';
import { choiceControlOptions, choiceKeys } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { FieldGroup } from '../field-group.js';
import type { SelectFieldProps } from './form-select.types.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
const ARIA_TARGET = '[data-select-trigger]';

/**
 * @remarks
 * `value` is the option's own value, or a list of them with `multiple`, while `rui-select` holds the text of
 * the chosen options' values as a list.
 */
@customElement('se-select', {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ARIA_TARGET },
})
export class SeSelect extends ChoiceHost<string[]> {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeSelect, 'name' | 'disabled' | 'value' | 'options' | 'unsettled' | 'multiple' | 'placeholder'>
	>;

	/** The field's context, painted onto the `ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@prop({ type: Boolean, defaultValue: false }) multiple = false;
	@prop({ type: String }) placeholder = '';

	protected get controlTag(): string {
		return 'rui-select';
	}

	protected override toControl(value: ChoiceValue): string[] {
		return choiceKeys(value);
	}

	protected override fromControl(held: unknown): ChoiceValue {
		return this.chosen(held, this.multiple);
	}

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

registerHostControl('se-select', { mode: 'wraps' });

export function FormSelect(config: SelectFieldProps) {
	return (
		<FieldGroup config={config} labelFor={false}>
			<SeSelect
				name={config.name}
				disabled={config.disabled}
				options={config.options}
				unsettled={!hasSettledOptions(config)}
				multiple={Boolean(config.multiple)}
				placeholder={config.placeholder}
				value={config.defaultValue}
			/>
		</FieldGroup>
	);
}
