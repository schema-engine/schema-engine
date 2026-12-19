import { bindTo, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { findChoiceOption } from '@schema-engine/forms';
import { choiceKeys } from '../../lib/choice-value.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
export const RADIO_GROUP_ARIA_TARGET = '[data-radio-group-root]';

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
}
