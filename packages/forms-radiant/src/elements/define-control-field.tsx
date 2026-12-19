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

/** `never` as the `control` of a union of kinds, which would leave the control a field renders to run time. */
type OneControl<K, All = K> = K extends unknown ? ([All] extends [K] ? unknown : { control: never }) : never;

/**
 * HTML's custom element name, without `.`.
 *
 * @remarks
 * Radiant UI lists each control's tag in one CSS selector as it is, where a `.` reads as a class and a character no
 * tag name holds breaks every later lookup.
 */
const TAG_NAME =
	/^[a-z][-0-9_a-z\u{B7}\u{C0}-\u{D6}\u{D8}-\u{F6}\u{F8}-\u{37D}\u{37F}-\u{1FFF}\u{200C}-\u{200D}\u{203F}\u{2040}\u{2070}-\u{218F}\u{2C00}-\u{2FEF}\u{3001}-\u{D7FF}\u{F900}-\u{FDCF}\u{FDF0}-\u{FFFD}\u{10000}-\u{EFFFF}]*$/u;

/** The hyphenated names HTML keeps for SVG and MathML. */
const HTML_RESERVED_NAMES = new Set([
	'annotation-xml',
	'color-profile',
	'font-face',
	'font-face-src',
	'font-face-uri',
	'font-face-format',
	'font-face-name',
	'missing-glyph',
]);

/** The prefixes of Schema Engine's and Radiant UI's own tags, some of which a lazy widget defines only later. */
const LIBRARY_PREFIX = /^(?:se|rui)-/;

/**
 * Throws, naming `tag`, unless a control field can take it.
 *
 * @remarks
 * Runs before anything is registered: Radiant UI keeps a tag it was given for good, and the registry a server installs
 * takes any name.
 */
function assertFreeTag(tag: string): void {
	if (typeof customElements === 'undefined') {
		throw new Error(
			`defineControlField: there is no custom element registry to define '${tag}' in. On a server, import '@ecopages/radiant/server/install-ssr-runtime' before the module that defines it.`,
		);
	}
	if (!tag.includes('-') || !TAG_NAME.test(tag) || HTML_RESERVED_NAMES.has(tag)) {
		throw new Error(
			`defineControlField: '${tag}' is not a custom element name. Start with a lowercase letter, include a hyphen, and use no uppercase letter, space or '.'.`,
		);
	}
	if (LIBRARY_PREFIX.test(tag)) {
		throw new Error(
			`defineControlField: the tag '${tag}' starts with a reserved prefix. 'se-' is Schema Engine's and 'rui-' is Radiant UI's; give the field a prefix of your own.`,
		);
	}
	if (customElements.get(tag)) {
		throw new Error(`defineControlField: the tag '${tag}' is already defined. Give the field a tag of its own.`);
	}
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
 * @param tag - The custom element's tag: a custom element name without `.`, not defined yet, and not under `se-` or
 * `rui-`. Anything else throws, naming the tag, and registers nothing.
 * @param spec - `control`, one kind and not a union of them, picks the value the tag holds, the Radiant UI control it
 * wraps and the part of it that takes the field's ARIA; `render` returns that control, with its own markup around it
 *
 * @remarks
 * The tag holds the value the element declares, so a number stays a number, and maps it to and from what the control
 * holds. `render` receives the second ({@link ControlFieldProps}) and runs again when it changes, on the server too.
 * The label, description and error are the field's, as around a built-in element. Call it once for a tag, at module
 * scope, in a module both the server and the client import.
 */
export function defineControlField<K extends ControlKind>(
	tag: `${string}-${string}`,
	spec: { control: K; render: (props: ControlFieldProps[K]) => JsxRenderable } & OneControl<K>,
): (config: FieldConfigByKind[K]) => JsxRenderable {
	assertFreeTag(tag);
	registerHostControl(tag, { mode: 'wraps' });
	const { define, field }: ControlKindDefinition<K> = CONTROL_KINDS[spec.control];
	define(tag, spec.render);
	return (config) => field(tag, config);
}
