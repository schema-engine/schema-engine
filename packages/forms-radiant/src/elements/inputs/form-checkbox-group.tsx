import { bindTo, customElement, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiCheckboxGroup } from '@ecopages/radiant-ui/checkbox-group';
import { ChoiceHost, type ChoiceValue } from '../../lib/choice-host.js';
import { choiceControlOptions, choiceKeys } from '../../lib/choice-value.js';
import { registerHostControl } from '../../lib/control-host.js';
import { CHECKBOX_GROUP_TAG } from './form-checkbox-group.view.js';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
const ARIA_TARGET = '[data-checkbox-group-root]';

/**
 * @remarks
 * `value` is the list of the checked options' own values, while `rui-checkbox-group` holds the text of them.
 * The group announces a change through its checkbox inputs.
 */
@customElement(CHECKBOX_GROUP_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ARIA_TARGET },
})
export class SeCheckboxGroup extends ChoiceHost<string[]> {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeCheckboxGroup, 'name' | 'disabled' | 'value' | 'options' | 'unsettled' | 'orientation'>
	>;

	/** The field's context, painted onto the `ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(ARIA_TARGET, 'group'))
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
		for (const input of this.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
			if (invalid) input.setAttribute('aria-invalid', 'true');
			else input.removeAttribute('aria-invalid');
		}
	}

	@prop({ type: String }) orientation: 'horizontal' | 'vertical' = 'vertical';

	protected get controlTag(): string {
		return 'rui-checkbox-group';
	}

	protected override isValueEvent(target: Element): boolean {
		return target.localName === 'input' && this.control?.contains(target) === true;
	}

	protected override toControl(value: ChoiceValue): string[] {
		return choiceKeys(value);
	}

	protected override fromControl(held: unknown): ChoiceValue {
		return this.chosen(held, true);
	}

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
