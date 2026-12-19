/**
 * Which inputs of a field's control are its own: the ones that are part of the Radiant UI control.
 *
 * @remarks
 * An application may put checkboxes and inputs of its own inside a control, such as a "Show archived" switch in a
 * list, or beside it in a tag's markup, and none of them is part of the field's value. Everything that reads, refuses,
 * restores or marks a field's inputs asks here.
 */

/**
 * The attribute a host around a Radiant UI control names the control's tag with.
 *
 * @remarks
 * A server prints it, so a field reads it before the host of the tag is defined. It is outside the `data-se-*` names
 * on purpose, which appearance axes write.
 */
export const WRAPPED_CONTROL_ATTRIBUTE = 'data-wraps-control';

type OwnInput = (part: Element, control: Element) => boolean;

/** An input of the control itself or of one of its options, and not of another control nested in it. */
const optionOf =
	(selector: string, owner: string): OwnInput =>
	(part, control) =>
		part.matches(selector) && part.closest(owner) === control;

const partOf =
	(selector: string): OwnInput =>
	(part) =>
		part.matches(selector);

const none: OwnInput = () => false;

/**
 * How each Radiant UI control tells its own inputs apart, by its tag: by the attributes and input types Radiant UI
 * itself finds them with, never by a class, which an application's own markup need not carry. A control that is not
 * listed, such as one of the application's own, is the control as a whole, so every input in it is its own.
 */
const RADIANT_OWN_INPUTS: ReadonlyMap<string, OwnInput> = new Map([
	['rui-checkbox', optionOf('input[type="checkbox"]', 'rui-checkbox')],
	['rui-switch', optionOf('input[type="checkbox"]', 'rui-switch')],
	['rui-radio-group', optionOf('input[type="radio"]', 'rui-radio-group')],
	['rui-checkbox-group', optionOf('rui-checkbox input[type="checkbox"]', 'rui-checkbox-group')],
	['rui-combobox', partOf('[data-combobox-input]')],
	['rui-number-field', partOf('[data-number-field-input]')],
	['rui-select', partOf('[data-autocomplete-input]')],
	['rui-date-field', partOf('[data-date-segment]')],
	['rui-date-input', partOf('[data-date-segment]')],
	['rui-date-range-picker', partOf('[data-date-segment]')],
	['rui-slider', none],
	['rui-knob', none],
	['rui-listbox', none],
	['rui-tag-group', none],
]);

/** The Radiant UI control a host wraps, or the control itself when it is none of the hosts. */
function innerControl(control: Element): Element | null {
	const wrapped = control.getAttribute(WRAPPED_CONTROL_ATTRIBUTE);
	return wrapped ? control.querySelector(wrapped) : control;
}

/** Whether `element` is the field's control, or an input or a part inside it that belongs to the control. */
export function isOwnInput(control: Element, element: Element): boolean {
	if (element === control) return true;
	const inner = innerControl(control);
	if (!inner) return false;
	if (element === inner) return true;
	return inner.contains(element) && (RADIANT_OWN_INPUTS.get(inner.localName)?.(element, inner) ?? true);
}

/** The native inputs of `control` that are its own, the control itself when it is one. */
export function ownInputs(control: Element): HTMLInputElement[] {
	const inputs = [...control.querySelectorAll('input')].filter((input) => isOwnInput(control, input));
	return control instanceof HTMLInputElement ? [control, ...inputs] : inputs;
}
