import { bindTo, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { controlHostOptions } from '../../lib/control-host.js';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { findChoiceOption } from '@schema-engine/forms';
import { choiceKeys } from '../../lib/choice-value.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
export const COMBOBOX_ARIA_TARGET = '[data-combobox-input]';

export const COMBOBOX_HOST_OPTIONS = controlHostOptions(COMBOBOX_ARIA_TARGET, 'rui-combobox');

/**
 * @remarks
 * `value` is the option's own value, or a list of them with `multiple`, while `rui-combobox` holds the text of
 * the chosen options' values as a list. The text typed to filter the options is not the value and leaves the
 * host untouched.
 */
export abstract class ComboboxHost extends ChoiceHost<string[]> {
	/** The field's context, painted onto the `COMBOBOX_ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(COMBOBOX_ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@prop({ type: Boolean, defaultValue: false }) multiple = false;
	@prop({ type: String }) placeholder = '';
	/** Printed on the text input, so it takes no typing before the scripts load; `se-field` refuses the picks. */
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;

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
	protected chosenText(): string | undefined {
		if (this.multiple) return undefined;
		const [key] = this.toControl(this.value);
		return key === undefined ? undefined : findChoiceOption(this.options, key)?.label;
	}
}
