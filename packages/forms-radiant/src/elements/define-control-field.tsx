import { customElement, type RadiantElement } from '@ecopages/radiant';
import type { JsxRenderable } from '@ecopages/jsx';
import type {
	CheckboxGroupFieldConfig,
	ComboboxFieldConfig,
	RadioFieldConfig,
	SelectFieldConfig,
	SliderFieldConfig,
} from '@schema-engine/forms/default-elements';
import { choiceControlOptions } from '../lib/choice-value.js';
import { controlHostOptions, registerHostControl } from '../lib/control-host.js';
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

/** What a tag was defined with. Its host reads `render` on each render, so a later definition replaces the markup. */
interface ControlFieldDefinition<K extends ControlKind> {
	readonly control: K;
	render: (props: ControlFieldProps[K]) => JsxRenderable;
	/** The elements of the tag that are on a page, in a shadow root too, which no query of the document reaches. */
	readonly connected: Set<RadiantElement>;
}

/** Where the class of a tag keeps its definition, so that a second copy of this module finds it too. */
const DEFINITION = /* @__PURE__ */ Symbol.for('@schema-engine/forms-radiant.controlField');

/** Keeps `element` in `connected` from each connection to the disconnection after it, so none that left is held. */
function trackWhileConnected(element: RadiantElement, connected: Set<RadiantElement>): void {
	element.registerConnectedCallback(() => connected.add(element));
	element.registerCleanupCallback(() => connected.delete(element));
}

/** What one control's field is made of: the host a tag of its own is defined with, and the field around it. */
interface ControlKindDefinition<K extends ControlKind> {
	/** Defines `tag` as a host that renders `definition` with what the control holds, and returns its class. */
	readonly define: (tag: string, definition: ControlFieldDefinition<K>) => CustomElementConstructor;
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
 * Throws, naming `tag`, unless a control field may have it.
 *
 * @remarks
 * Runs before anything is registered: Radiant UI keeps a tag it was given for good, and the registry a server installs
 * takes any name.
 */
function assertFieldTag(tag: string): void {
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
}

/**
 * Gives the tag of `defined` the markup of `spec`, and renders the elements of it on the page again.
 *
 * @remarks
 * A saved file runs its `defineControlField` again in development, and the registry keeps the first class of a tag.
 * Throws for a tag something else defined, and for another `control`, whose class could not hold its value.
 */
function replaceRender<K extends ControlKind>(
	tag: string,
	defined: CustomElementConstructor,
	spec: Pick<ControlFieldDefinition<K>, 'control' | 'render'>,
): void {
	const definition: ControlFieldDefinition<K> | undefined = Object.hasOwn(defined, DEFINITION)
		? Reflect.get(defined, DEFINITION)
		: undefined;
	if (!definition) {
		throw new Error(`defineControlField: the tag '${tag}' is already defined. Give the field a tag of its own.`);
	}
	if (definition.control !== spec.control) {
		throw new Error(
			`defineControlField: the tag '${tag}' is a '${definition.control}' field and cannot become a '${spec.control}' one. Give the field a tag of its own.`,
		);
	}
	definition.render = spec.render;
	for (const element of definition.connected) element.requestUpdate();
}

const CONTROL_KINDS: { readonly [K in ControlKind]: ControlKindDefinition<K> } = {
	select: {
		field: selectField,
		define: (tag, definition) => {
			@customElement(tag, controlHostOptions(SELECT_ARIA_TARGET))
			class SelectControlField extends SelectHost {
				constructor() {
					super();
					trackWhileConnected(this, definition.connected);
				}

				protected override renderControl(): JsxRenderable {
					return definition.render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						options: choiceControlOptions(this.options),
						selectionMode: this.multiple ? 'multiple' : 'single',
						placeholder: this.placeholder ?? '',
						messages: this.messages ?? undefined,
					});
				}
			}
			return SelectControlField;
		},
	},
	combobox: {
		field: comboboxField,
		define: (tag, definition) => {
			@customElement(tag, controlHostOptions(COMBOBOX_ARIA_TARGET))
			class ComboboxControlField extends ComboboxHost {
				constructor() {
					super();
					trackWhileConnected(this, definition.connected);
				}

				protected override renderControl(): JsxRenderable {
					return definition.render({
						name: this.name,
						disabled: this.disabled,
						value: this.toControl(this.value),
						options: choiceControlOptions(this.options),
						selectionMode: this.multiple ? 'multiple' : 'single',
						placeholder: this.placeholder ?? '',
						messages: this.messages ?? undefined,
						readOnly: this.readOnly,
						selectedLabel: this.chosenText(),
					});
				}
			}
			return ComboboxControlField;
		},
	},
	radio: {
		field: radioField,
		define: (tag, definition) => {
			@customElement(tag, controlHostOptions(RADIO_GROUP_ARIA_TARGET))
			class RadioControlField extends RadioGroupHost {
				constructor() {
					super();
					trackWhileConnected(this, definition.connected);
				}

				protected override renderControl(): JsxRenderable {
					return definition.render({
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
		define: (tag, definition) => {
			@customElement(tag, controlHostOptions(CHECKBOX_GROUP_ARIA_TARGET))
			class CheckboxGroupControlField extends CheckboxGroupHost {
				constructor() {
					super();
					trackWhileConnected(this, definition.connected);
				}

				protected override renderControl(): JsxRenderable {
					return definition.render({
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
		define: (tag, definition) => {
			@customElement(tag, controlHostOptions(SLIDER_ARIA_TARGET))
			class SliderControlField extends SliderHost {
				constructor() {
					super();
					trackWhileConnected(this, definition.connected);
				}

				protected override renderControl(): JsxRenderable {
					return definition.render({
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
 * @param tag - The custom element's tag: a custom element name without `.`, not under `se-` or `rui-`, and either free
 * or a control field of the same `control`. Anything else throws, naming the tag, and registers nothing.
 * @param spec - `control`, one kind and not a union of them, picks the value the tag holds, the Radiant UI control it
 * wraps and the part of it that takes the field's ARIA; `render` returns that control, with its own markup around it
 *
 * @remarks
 * The tag holds the value the element declares, so a number stays a number, and maps it to and from what the control
 * holds. `render` receives the second ({@link ControlFieldProps}) and runs again when it changes, on the server too.
 * The label, description and error are the field's, as around a built-in element. Call it at module scope, in a module
 * both the server and the client import.
 *
 * Calling it again with the same tag and `control` replaces `render`, so a saved file takes effect in development
 * without a reload. The elements on the page render again and keep their value; what the control alone held, such as
 * an open list, a typed query or focus, is lost where the new markup differs. Two widgets given one tag and one
 * `control` are not told apart: the last wins.
 */
export function defineControlField<K extends ControlKind>(
	tag: `${string}-${string}`,
	spec: { control: K; render: (props: ControlFieldProps[K]) => JsxRenderable } & OneControl<K>,
): (config: FieldConfigByKind[K]) => JsxRenderable {
	assertFieldTag(tag);
	const { define, field }: ControlKindDefinition<K> = CONTROL_KINDS[spec.control];
	const defined = customElements.get(tag);
	if (defined) {
		replaceRender(tag, defined, spec);
	} else {
		registerHostControl(tag, { mode: 'wraps' });
		const definition: ControlFieldDefinition<K> = {
			control: spec.control,
			render: spec.render,
			connected: new Set(),
		};
		Reflect.set(define(tag, definition), DEFINITION, definition);
	}
	return (config) => field(tag, config);
}
