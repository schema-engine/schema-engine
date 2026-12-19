import { onUpdated, prop } from '@ecopages/radiant';
import { FormAssociatedElement } from '@ecopages/radiant/form-associated-element';
import type { JsxRenderable } from '@ecopages/jsx';
import { createEventListenerController } from '@ecopages/radiant-ui/controllers';
import { announceControlConnect, registerFieldControl, type FieldControlAdapter } from '@ecopages/radiant-ui/form';
import { emitControlChange, emitControlCommit } from './field-control.js';
import { ownInputs, WRAPPED_CONTROL_ATTRIBUTE } from './own-inputs.js';
import { ServerPrintedHost } from './server-printed-host.js';

type ControlValidity = ReturnType<NonNullable<FieldControlAdapter['validity']>>;

const VALIDITY_FLAGS = [
	'valueMissing',
	'typeMismatch',
	'patternMismatch',
	'tooLong',
	'tooShort',
	'rangeUnderflow',
	'rangeOverflow',
	'stepMismatch',
	'badInput',
	'customError',
] as const;

const sameControlValue = (a: unknown, b: unknown): boolean =>
	Array.isArray(a) && Array.isArray(b)
		? a.length === b.length && a.every((entry, index) => entry === b[index])
		: a === b;

/**
 * A schema-engine host around one Radiant UI control, holding the value its element declares.
 *
 * @remarks
 * Radiant UI's choice controls keep text (`rui-select` and `rui-combobox` a list of strings, even for a single
 * choice; `rui-radio-group` a string) and its slider a list of numbers, while the form holds the value the
 * element declares: the option's own value, a number stays a number, and a single choice is one value. The host
 * is the one place the two meet, so `rui-form` connects the engine's container as it is: the host exposes the
 * declared `value`, writes it into the control as the control holds it ({@link toControl}) and reads what the
 * user chose back ({@link fromControl}).
 *
 * The control announces a user's change with native `input` (each change) and `change` (commit). The host
 * stops those inner events and dispatches its own on itself after `value` holds the new value, which is what
 * `rui-field` reads. A write to `value` from code (a default, a reset, `setValue`) reaches the control and
 * dispatches nothing. Radiant UI's own ARIA target (`data-rui-aria-target` on the host) is painted from the
 * field's context by each host with `@bindTo(fieldAriaBindings(selector, role))`, which also marks it as the field's.
 * Pass the `role` of a `group` or `list` target: neither takes `aria-required` or `aria-invalid`, so the field writes
 * neither. The control's native validity is the host's.
 *
 * Register the tag with {@link registerHostControl}, in `wraps` mode.
 */
export abstract class ControlHost<TValue, THeld = unknown> extends ServerPrintedHost {
	@prop({ type: String }) name = '';
	@prop({ type: Boolean, defaultValue: false }) disabled = false;

	/** The value the element declares. */
	abstract get value(): TValue;
	abstract set value(value: TValue);

	/** What the control holds for the declared value. */
	protected abstract toControl(value: TValue): THeld;

	/** The declared value for what the control holds. */
	protected abstract fromControl(held: unknown): TValue;

	/** The Radiant UI control, holding the declared value as {@link toControl} maps it. */
	protected abstract renderControl(): JsxRenderable;

	/**
	 * The control inside a plain element, `display: contents` in the renderer's stylesheet.
	 *
	 * @remarks
	 * `@ecopages/jsx` renders, rather than hydrates, a view whose root is a custom element that takes its children as
	 * a value, which every Radiant UI control does. With the control as the root, a host upgrading over server markup
	 * replaced the control the server printed; under a plain root it adopts it.
	 */
	override render(): JsxRenderable {
		return <div data-se-control-root="">{this.renderControl()}</div>;
	}

	constructor() {
		super();
		createEventListenerController(this, {
			getTarget: () => this,
			type: ['input', 'change'],
			listener: (event) => this.relayValueEvent(event),
		});
	}

	/**
	 * @remarks
	 * A visitor changes the control in one of two ways before the host is defined: a press ticks a native checkbox or
	 * radio, and a Radiant UI control that upgraded already takes a pick or a drag into its own `value`, which no input
	 * shows. A field the server printed read-only keeps nothing: the first render writes the printed value back. The
	 * lazy widgets' hold on a field is no such read-only, so a pick made while one loads is kept.
	 */
	protected override takeEarlierChange(): (() => void) | undefined {
		if (this.closest('se-field')?.hasAttribute('data-se-read-only')) return undefined;
		const held = this.tickedInputs() ?? this.upgradedValue();
		if (held === undefined) return undefined;
		return () => {
			this.value = this.fromControl(held);
			emitControlChange(this, { commit: true });
		};
	}

	/** The values ticked in the control's own checkboxes and radios, when they are not the ones the server printed. */
	private tickedInputs(): string[] | undefined {
		const inputs = ownInputs(this).filter((input) => input.type === 'checkbox' || input.type === 'radio');
		if (inputs.every((input) => input.checked === input.defaultChecked)) return undefined;
		return inputs.filter((input) => input.checked).map((input) => input.value);
	}

	/**
	 * What an upgraded control holds, when the visitor changed it.
	 *
	 * @remarks
	 * A control the server printed no value for shows a default of its own, as a slider does, which the host's value
	 * does not say. The control's form reset does: it puts back what the control upgraded with.
	 */
	private upgradedValue(): unknown {
		const control = this.control;
		if (!(control instanceof FormAssociatedElement)) return undefined;
		const held: unknown = Reflect.get(control, 'value');
		if (sameControlValue(held, this.toControl(this.value))) return undefined;
		control.formResetCallback();
		return sameControlValue(held, Reflect.get(control, 'value')) ? undefined : held;
	}

	protected override onConnected(): void {
		super.onConnected();
		announceControlConnect(this);
	}

	/** The wrapped Radiant UI control, once the host has rendered it. */
	protected get control(): (HTMLElement & { value?: unknown }) | null {
		const tag = this.getAttribute(WRAPPED_CONTROL_ATTRIBUTE);
		return tag ? this.querySelector(tag) : null;
	}

	/**
	 * Whether an event from inside the host is the control announcing its value.
	 *
	 * @remarks
	 * Radiant UI's other inner events, such as a combobox's query text, are not the value and pass through. A
	 * group (`rui-radio-group`, `rui-checkbox-group`) announces through its own inputs (`isOwnInput`), so it
	 * overrides this.
	 */
	protected isValueEvent(target: Element): boolean {
		return target === this.control;
	}

	/** The element whose native validity is the control's: the control itself, unless it leaves that to an input. */
	protected get validitySource(): Element | null {
		return this.control;
	}

	/**
	 * What the control's native validity says, as the field reads it from a registered host.
	 *
	 * @remarks A source with no native validity, such as a control that is not form-associated, reports nothing.
	 */
	validity(): ControlValidity {
		const source = this.validitySource;
		if (!source) return undefined;
		const validity: unknown = Reflect.get(source, 'validity');
		if (typeof validity !== 'object' || validity === null) return undefined;
		const valid = Reflect.get(validity, 'valid');
		if (typeof valid !== 'boolean') return undefined;
		const message = Reflect.get(source, 'validationMessage');
		const text = typeof message === 'string' ? message : undefined;
		if (valid) return { valid, message: text };
		return {
			valid,
			type: VALIDITY_FLAGS.find((flag) => Reflect.get(validity, flag) === true) ?? 'customError',
			message: text,
		};
	}

	private relayValueEvent(event: Event): void {
		const { target } = event;
		if (target === this || !(target instanceof Element) || !this.isValueEvent(target)) return;
		event.stopPropagation();
		const held = this.control?.value;
		this.value = this.fromControl(held);
		if (event.type === 'input') emitControlChange(this);
		else emitControlCommit(this);
	}

	@onUpdated(['value'])
	writeControl(): void {
		const control = this.control;
		if (!control) return;
		const next = this.toControl(this.value);
		if (!sameControlValue(control.value, next)) control.value = next;
	}
}

/**
 * What a form host presents, which decides how `rui-field` reads, writes and names it.
 *
 * - `wraps`: the host wraps a Radiant UI control ({@link ControlHost}): `select`, `combobox`, `radio`, `checkbox
 *   group`, `slider` and `number`. The host is not form-associated, and the field reads its validity from the control inside.
 * - `owns`: the host renders its own control (`se-input-otp`, `se-masked-input`, `se-drop-zone`). A
 *   form-associated host holds text, which the field writes as text. A host with `held: 'files'` holds a list of
 *   files in `files`.
 *
 * Every host carries its own `name`, which the field registers it under.
 */
export type HostControl = { readonly mode: 'wraps' } | { readonly mode: 'owns'; readonly held?: 'text' | 'files' };

/**
 * The element options of a form host: it is a control of the field, which paints its ARIA on `ariaTarget` inside it.
 *
 * @param wraps - The tag of the Radiant UI control of a {@link ControlHost}; a host that owns its control passes none.
 */
export const controlHostOptions = (ariaTarget: string, wraps?: string) => ({
	hostAttributes: {
		'data-rui-control': '',
		'data-rui-aria-target': ariaTarget,
		...(wraps && { [WRAPPED_CONTROL_ATTRIBUTE]: wraps }),
	},
});

/**
 * Coerces a store value to the string a text control holds.
 *
 * @remarks
 * Strings pass through; numbers, booleans and bigints are stringified. `null`, `undefined` and
 * values with no sensible text form (objects, arrays, symbols, functions) become `''` instead of
 * `'[object Object]'`.
 */
function toControlString(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
	return '';
}

/**
 * Registers a form host with `rui-field`, in the {@link HostControl} mode it presents its control in.
 *
 * @remarks
 * The field reads and writes the host's declared value, so a store write (a default, a reset, `setValue`) reaches the
 * control through the host's setter. The one registration every schema-engine host goes through, so the modes differ
 * only in what {@link HostControl} says.
 */
export function registerHostControl(tagName: string, control: HostControl): void {
	if (control.mode === 'wraps') {
		registerFieldControl(tagName, {
			read: (host) => Reflect.get(host, 'value'),
			write: (host, value) => {
				Reflect.set(host, 'value', value);
			},
			validity: (host) => (host instanceof ControlHost ? host.validity() : undefined),
		});
		return;
	}
	if (control.held === 'files') {
		registerFieldControl(tagName, {
			read: (host) => Reflect.get(host, 'files'),
			write: (host, value) => {
				Reflect.set(host, 'files', Array.isArray(value) ? value : []);
			},
		});
		return;
	}
	registerFieldControl(tagName, {
		read: (host) => Reflect.get(host, 'value'),
		write: (host, value) => {
			Reflect.set(host, 'value', toControlString(value));
		},
	});
}
