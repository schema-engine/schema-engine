import { bindTo, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { controlHostOptions } from '../../lib/control-host.js';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { choiceKeys } from '../../lib/choice-value.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
export const SELECT_ARIA_TARGET = '[data-select-trigger]';

export const SELECT_HOST_OPTIONS = controlHostOptions(SELECT_ARIA_TARGET, 'rui-select');

/**
 * @remarks
 * `value` is the option's own value, or a list of them with `multiple`, while `rui-select` holds the text of
 * the chosen options' values as a list.
 */
export abstract class SelectHost extends ChoiceHost<string[]> {
	/** The field's context, painted onto the `SELECT_ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(SELECT_ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@prop({ type: Boolean, defaultValue: false }) multiple = false;
	@prop({ type: String }) placeholder = '';

	protected override toControl(value: ChoiceValue): string[] {
		return choiceKeys(value);
	}

	protected override fromControl(held: unknown): ChoiceValue {
		return this.chosen(held, this.multiple);
	}
}
