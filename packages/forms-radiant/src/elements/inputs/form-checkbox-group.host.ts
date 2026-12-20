import { bindTo, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { controlHostOptions } from '../../lib/control-host.js';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { choiceKeys } from '../../lib/choice-value.js';
import { isOwnInput, ownInputs } from '../../lib/own-inputs.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
export const CHECKBOX_GROUP_ARIA_TARGET = '[data-checkbox-group-root]';

export const CHECKBOX_GROUP_HOST_OPTIONS = controlHostOptions(CHECKBOX_GROUP_ARIA_TARGET, 'rui-checkbox-group');

/**
 * @remarks
 * `value` is the list of the checked options' own values, while `rui-checkbox-group` holds the text of them.
 * The group announces a change through its checkbox inputs.
 */
export abstract class CheckboxGroupHost extends ChoiceHost<string[]> {
	/** The field's context, painted onto the `CHECKBOX_GROUP_ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(CHECKBOX_GROUP_ARIA_TARGET, 'group'))
	protected field?: FieldContextValue = undefined;

	/**
	 * Marks each checkbox invalid while the field is.
	 *
	 * @remarks
	 * The `group` role takes no `aria-invalid`, so `fieldAriaBindings` writes none on it and leaves the checkboxes the
	 * group holds to the host. It runs after the update that rendered them, so a checkbox added with the options is marked.
	 */
	protected override updated(changed: ReadonlySet<string>): void {
		super.updated(changed);
		const invalid = this.field?.invalid === true;
		for (const input of ownInputs(this)) {
			if (invalid) input.setAttribute('aria-invalid', 'true');
			else input.removeAttribute('aria-invalid');
		}
	}

	@prop({ type: String }) orientation: 'horizontal' | 'vertical' = 'vertical';

	protected override isValueEvent(target: Element): boolean {
		return target instanceof HTMLInputElement && isOwnInput(this, target);
	}

	protected override toControl(value: ChoiceValue): string[] {
		return choiceKeys(value);
	}

	protected override fromControl(held: unknown): ChoiceValue {
		return this.chosen(held, true);
	}
}
