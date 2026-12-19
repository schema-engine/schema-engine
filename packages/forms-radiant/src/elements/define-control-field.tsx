import { customElement } from '@ecopages/radiant';
import type { JsxRenderable } from '@ecopages/jsx';
import type {
	CheckboxGroupFieldConfig,
	ComboboxFieldConfig,
	RadioFieldConfig,
	SelectFieldConfig,
	SliderFieldConfig,
} from '@schema-engine/forms/default-elements';
import { choiceControlOptions } from '../lib/choice-value.js';
import { registerHostControl } from '../lib/control-host.js';
import type { ControlFieldProps } from './control-field.types.js';
import { CHECKBOX_GROUP_ARIA_TARGET, CheckboxGroupHost } from './inputs/form-checkbox-group.host.js';
import { checkboxGroupField } from './inputs/form-checkbox-group.view.js';
import { COMBOBOX_ARIA_TARGET, ComboboxHost } from './inputs/form-combobox.host.js';
import { comboboxField } from './inputs/form-combobox.view.js';
import { RADIO_GROUP_ARIA_TARGET, RadioGroupHost } from './inputs/form-radio.host.js';
import { radioField } from './inputs/form-radio.view.js';
import { SELECT_ARIA_TARGET, SelectHost } from './inputs/form-select.host.js';
import { selectField } from './inputs/form-select.view.js';
import { SLIDER_ARIA_TARGET, SliderHost } from './inputs/form-slider.host.js';
import { sliderField } from './inputs/form-slider.view.js';

/** The element config a field of each control renders. */
interface FieldConfigByKind {
	select: SelectFieldConfig;
	combobox: ComboboxFieldConfig;
	radio: RadioFieldConfig;
	'checkbox-group': CheckboxGroupFieldConfig;
	slider: SliderFieldConfig;
}

type ControlKind = keyof FieldConfigByKind;

/** What one control's field is made of: the host a tag of its own is defined with, and the field around it. */
interface ControlKindDefinition<K extends ControlKind> {
	/** Defines `tag` as a host that renders `render` with what the control holds, and returns its class. */
	readonly define: (tag: string, render: (props: ControlFieldProps[K]) => JsxRenderable) => CustomElementConstructor;
	readonly field: (tag: string, config: FieldConfigByKind[K]) => JsxRenderable;
}

const hostOptions = (ariaTarget: string) => ({
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ariaTarget },
});

const CONTROL_KINDS: { readonly [K in ControlKind]: ControlKindDefinition<K> } = {
	select: {
		field: selectField,
		define: (tag, render) => {
			@customElement(tag, hostOptions(SELECT_ARIA_TARGET))
			class SelectControlField extends SelectHost {
				protected override renderControl(): JsxRenderable {
					return render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						options: choiceControlOptions(this.options),
						selectionMode: this.multiple ? 'multiple' : 'single',
						placeholder: this.placeholder ?? '',
					});
				}
			}
			return SelectControlField;
		},
	},
	combobox: {
		field: comboboxField,
		define: (tag, render) => {
			@customElement(tag, hostOptions(COMBOBOX_ARIA_TARGET))
			class ComboboxControlField extends ComboboxHost {
				protected override renderControl(): JsxRenderable {
					return render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						options: choiceControlOptions(this.options),
						selectionMode: this.multiple ? 'multiple' : 'single',
						placeholder: this.placeholder ?? '',
						selectedLabel: this.chosenText(),
					});
				}
			}
			return ComboboxControlField;
		},
	},
	radio: {
		field: radioField,
		define: (tag, render) => {
			@customElement(tag, hostOptions(RADIO_GROUP_ARIA_TARGET))
			class RadioControlField extends RadioGroupHost {
				protected override renderControl(): JsxRenderable {
					return render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						options: choiceControlOptions(this.options).map((option) => ({
							...option,
							disabled: option.disabled || this.disabled,
						})),
					});
				}
			}
			return RadioControlField;
		},
	},
	'checkbox-group': {
		field: checkboxGroupField,
		define: (tag, render) => {
			@customElement(tag, hostOptions(CHECKBOX_GROUP_ARIA_TARGET))
			class CheckboxGroupControlField extends CheckboxGroupHost {
				protected override renderControl(): JsxRenderable {
					return render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						options: choiceControlOptions(this.options),
						orientation: this.orientation ?? 'vertical',
					});
				}
			}
			return CheckboxGroupControlField;
		},
	},
	slider: {
		field: sliderField,
		define: (tag, render) => {
			@customElement(tag, hostOptions(SLIDER_ARIA_TARGET))
			class SliderControlField extends SliderHost {
				protected override renderControl(): JsxRenderable {
					return render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						min: this.min,
						max: this.max,
						step: this.step,
						orientation: this.orientation ?? 'horizontal',
						readOnly: this.readOnly,
					});
				}
			}
			return SliderControlField;
		},
	},
};

/**
 * Defines a custom element of your own that renders a Radiant UI control, and returns the `render` of an element that
 * uses it: `{ ...SelectElementContract, render: defineControlField('acme-select', { control: 'select', render }) }`.
 *
 * @param tag - The custom element's tag, which must not be defined yet
 * @param spec - `control` picks the value the tag holds, the Radiant UI control it wraps and the part of it that takes
 * the field's ARIA; `render` returns that control, with its own markup around it
 *
 * @remarks
 * The tag holds the value the element declares, so a number stays a number, and maps it to and from what the control
 * holds. `render` receives the second ({@link ControlFieldProps}) and runs again when it changes, on the server too.
 * The label, description and error are the field's, as around a built-in element. Call it once for a tag, at module
 * scope, in a module both the server and the client import.
 */
export function defineControlField<K extends ControlKind>(
	tag: `${string}-${string}`,
	spec: { control: K; render: (props: ControlFieldProps[K]) => JsxRenderable },
): (config: FieldConfigByKind[K]) => JsxRenderable {
	if (customElements.get(tag)) {
		throw new Error(`defineControlField: the tag '${tag}' is already defined. Give the field a tag of its own.`);
	}
	registerHostControl(tag, { mode: 'wraps' });
	const { define, field }: ControlKindDefinition<K> = CONTROL_KINDS[spec.control];
	define(tag, spec.render);
	return (config) => field(tag, config);
}
