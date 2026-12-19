/**
 * What the form is told as a user visits each default element: the one behaviour spec that every renderer's fields run.
 *
 * @remarks
 * A visit is the time focus is in a field. However the user enters (a Tab from the field before, or a pointer
 * press), whatever they do inside it (move between its controls, open and use its popup) and however they leave (a
 * Tab out, or a pointer press elsewhere), the form hears one `focus` and one `blur` of the field's path: a move
 * between two controls of the field, or into a popup it renders, is neither. A renderer that reported per inner
 * element would validate a required checkbox group the moment the user tabs from its first box to its second.
 *
 * Each case names the element, the target a pointer press enters it by (found by role and accessible name, or by
 * the text it shows, so any renderer's markup answers) and what the user does inside it, once with the keyboard and
 * once with the pointer. A check, a switch or an option is pressed by its visible label, as a user does, since the
 * input itself is visually hidden in some renderers. Where a renderer's markup differs, it adapts the case in the
 * driver (`test-utils/field-focus-acceptance.ts`) instead of the table being written for one renderer.
 */

/**
 * Something a user presses, found the way a user finds it: a control by its role and accessible name, or a thing on
 * the page by the text it shows (a checkbox's visible label, a drop zone's surface).
 */
export type FieldFocusTarget = { readonly role: string; readonly name: string | RegExp } | { readonly text: string };

/** One thing a user does inside a field. */
export type FieldFocusAction = { readonly click: FieldFocusTarget } | { readonly press: string };

export interface FieldFocusCase {
	readonly name: string;
	/** The element config; its `name` is the path the form is told about. */
	readonly element: Readonly<Record<string, unknown> & { name: string }>;
	/** The control a pointer press lands on to enter the field. The keyboard enters with a Tab from the field before. */
	readonly target: FieldFocusTarget;
	/** What the user does after entering and before leaving, which must not blur the field. */
	readonly inside: {
		readonly keyboard: readonly FieldFocusAction[];
		readonly pointer: readonly FieldFocusAction[];
	};
	/**
	 * `false` where the markup binds the field's label to no control that takes focus (a group's label), so pressing it,
	 * after entering the field with the keyboard, is a leave. Otherwise the browser takes focus off the field for as long as the
	 * press lasts and gives it back to the control, which is still one visit. A renderer whose label focuses nothing for
	 * an element lists it in its adaptation, with the reason.
	 */
	readonly labelRefocuses?: false;
	/**
	 * `true` where the field is given a second control that takes focus when it is pressed, to see what the form does when
	 * the user moves between two controls of a field with the press of a pointer. The control gives its focus up before
	 * the press ends, as a widget does that blurs its own control, and the field's blur comes once the press settles, not
	 * while it lasts.
	 */
	readonly pressesAnotherControl?: true;
}

const options = [
	{ value: 'apple', label: 'Apple' },
	{ value: 'pear', label: 'Pear' },
];

export const fieldFocusBehaviour: readonly FieldFocusCase[] = [
	{
		name: 'input',
		element: { $type: 'input', id: 'text', name: 'text', label: 'Text' },
		target: { role: 'textbox', name: 'Text' },
		inside: { keyboard: [{ press: 'a' }], pointer: [{ press: 'a' }] },
		pressesAnotherControl: true,
	},
	{
		name: 'textarea',
		element: { $type: 'textarea', id: 'note', name: 'note', label: 'Note' },
		target: { role: 'textbox', name: 'Note' },
		inside: { keyboard: [{ press: 'a' }], pointer: [{ press: 'a' }] },
	},
	{
		name: 'number',
		element: { $type: 'number', id: 'amount', name: 'amount', label: 'Amount' },
		target: { role: 'textbox', name: 'Amount' },
		inside: { keyboard: [{ press: '1' }, { press: 'ArrowUp' }], pointer: [{ press: '1' }] },
	},
	{
		name: 'masked-input',
		element: { $type: 'masked-input', id: 'code', name: 'code', label: 'Code', mask: '00-00' },
		target: { role: 'textbox', name: 'Code' },
		inside: { keyboard: [{ press: '1' }], pointer: [{ press: '1' }] },
	},
	{
		name: 'input-otp',
		element: { $type: 'input-otp', id: 'otp', name: 'otp', label: 'One-time code', length: 4 },
		target: { role: 'textbox', name: 'One-time code' },
		inside: { keyboard: [{ press: '1' }], pointer: [{ press: '1' }] },
	},
	{
		name: 'checkbox',
		element: { $type: 'checkbox', id: 'agree', name: 'agree', label: 'Agree' },
		target: { text: 'Agree' },
		inside: { keyboard: [{ press: ' ' }], pointer: [{ click: { text: 'Agree' } }] },
	},
	{
		name: 'switch',
		element: { $type: 'switch', id: 'notify', name: 'notify', label: 'Notify' },
		target: { text: 'Notify' },
		inside: { keyboard: [{ press: ' ' }], pointer: [{ click: { text: 'Notify' } }] },
	},
	{
		name: 'checkbox-group',
		element: {
			$type: 'checkbox-group',
			id: 'topics',
			name: 'topics',
			label: 'Topics',
			options: [
				{ value: 'a', label: 'Alpha' },
				{ value: 'b', label: 'Beta' },
				{ value: 'c', label: 'Gamma' },
			],
		},
		target: { text: 'Alpha' },
		inside: {
			keyboard: [{ press: 'Tab' }, { press: ' ' }, { press: 'Tab' }],
			pointer: [{ click: { text: 'Beta' } }, { click: { text: 'Gamma' } }],
		},
		labelRefocuses: false,
	},
	{
		name: 'radio',
		element: { $type: 'radio', id: 'size', name: 'size', label: 'Size', options },
		target: { text: 'Apple' },
		inside: {
			keyboard: [{ press: 'ArrowDown' }],
			pointer: [{ click: { text: 'Pear' } }, { click: { text: 'Apple' } }],
		},
		labelRefocuses: false,
	},
	{
		name: 'slider',
		element: { $type: 'slider', id: 'level', name: 'level', label: 'Level', min: 0, max: 10 },
		target: { role: 'slider', name: 'Level' },
		inside: { keyboard: [{ press: 'ArrowRight' }], pointer: [{ press: 'ArrowRight' }] },
	},
	{
		name: 'select',
		element: { $type: 'select', id: 'fruit', name: 'fruit', label: 'Fruit', options },
		target: { role: 'combobox', name: 'Fruit' },
		inside: {
			keyboard: [{ press: 'Enter' }, { press: 'ArrowDown' }, { press: 'Enter' }],
			pointer: [{ click: { role: 'option', name: 'Pear' } }],
		},
	},
	{
		name: 'combobox',
		element: { $type: 'combobox', id: 'pick', name: 'pick', label: 'Pick', options },
		target: { role: 'combobox', name: 'Pick' },
		inside: {
			keyboard: [{ press: 'ArrowDown' }, { press: 'ArrowDown' }, { press: 'Enter' }],
			pointer: [{ click: { role: 'option', name: 'Pear' } }],
		},
	},
	{
		name: 'date',
		element: { $type: 'date', id: 'day', name: 'day', label: 'Day' },
		target: { role: 'button', name: 'Day' },
		inside: { keyboard: [{ press: 'Enter' }, { press: 'Escape' }], pointer: [{ press: 'Escape' }] },
	},
	{
		name: 'date-range',
		element: { $type: 'date-range', id: 'stay', name: 'stay', label: 'Stay' },
		target: { role: 'button', name: 'Stay' },
		inside: { keyboard: [{ press: 'Enter' }, { press: 'Escape' }], pointer: [{ press: 'Escape' }] },
	},
	{
		name: 'phone-input',
		element: { $type: 'phone-input', id: 'phone', name: 'phone', label: 'Phone', defaultCountry: 'US' },
		target: { role: 'textbox', name: 'Phone' },
		inside: {
			keyboard: [
				{ press: 'Enter' },
				{ press: 'ArrowDown' },
				{ press: 'Enter' },
				{ press: 'Tab' },
				{ press: '1' },
			],
			pointer: [
				{ click: { role: 'button', name: /^Phone number country/ } },
				{ click: { role: 'option', name: /France/ } },
				{ press: '1' },
			],
		},
	},
	{
		name: 'drop-zone',
		element: { $type: 'drop-zone', id: 'files', name: 'files', label: 'Files' },
		target: { text: 'Upload a file' },
		inside: { keyboard: [], pointer: [] },
	},
];
