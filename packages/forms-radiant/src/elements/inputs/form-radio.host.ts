import { bindTo, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { controlHostOptions } from '../../lib/control-host.js';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { findChoiceOption } from '@schema-engine/forms';
import { choiceKeys } from '../../lib/choice-value.js';
import { isOwnInput } from '../../lib/own-inputs.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
export const RADIO_GROUP_ARIA_TARGET = '[data-radio-group-root]';

export const RADIO_GROUP_HOST_OPTIONS = controlHostOptions(RADIO_GROUP_ARIA_TARGET, 'rui-radio-group');

/**
 * @remarks
 * `value` is the chosen option's own value, while `rui-radio-group` holds its text. The group announces a
 * choice through its radio inputs.
 */
export abstract class RadioGroupHost extends ChoiceHost<string> {
	/** The field's context, painted onto the `RADIO_GROUP_ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(RADIO_GROUP_ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	protected override isValueEvent(target: Element): boolean {
		return target instanceof HTMLInputElement && isOwnInput(this, target);
	}

	protected override toControl(value: ChoiceValue): string {
		return choiceKeys(value)[0] ?? '';
	}

	protected override fromControl(held: unknown): ChoiceValue {
		const key = choiceKeys(held)[0];
		return key === undefined ? '' : (findChoiceOption(this.options, key)?.value ?? key);
	}
}
