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
 * Each case names the element, the control a pointer press enters it by (found by role and accessible name, so
 * any renderer's markup answers) and what the user does inside it, once with the keyboard and once with the
 * pointer. The driver is `test-utils/field-focus-acceptance.ts`.
 */

/** A control, found the way a user finds it: by its role and accessible name. */
export interface FieldFocusTarget {
	readonly role: string;
	readonly name: string | RegExp;
}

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
		target: { role: 'checkbox', name: 'Agree' },
		inside: { keyboard: [{ press: ' ' }], pointer: [{ click: { role: 'checkbox', name: 'Agree' } }] },
	},
	{
		name: 'switch',
		element: { $type: 'switch', id: 'notify', name: 'notify', label: 'Notify' },
		target: { role: 'switch', name: 'Notify' },
		inside: { keyboard: [{ press: ' ' }], pointer: [{ click: { role: 'switch', name: 'Notify' } }] },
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
		target: { role: 'checkbox', name: 'Alpha' },
		inside: {
			keyboard: [{ press: 'Tab' }, { press: ' ' }, { press: 'Tab' }],
			pointer: [{ click: { role: 'checkbox', name: 'Beta' } }, { click: { role: 'checkbox', name: 'Gamma' } }],
		},
	},
	{
		name: 'radio',
		element: { $type: 'radio', id: 'size', name: 'size', label: 'Size', options },
		target: { role: 'radio', name: 'Apple' },
		inside: {
			keyboard: [{ press: 'ArrowDown' }],
			pointer: [{ click: { role: 'radio', name: 'Pear' } }, { click: { role: 'radio', name: 'Apple' } }],
		},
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
				{ click: { role: 'button', name: 'US' } },
				{ click: { role: 'option', name: /France/ } },
				{ press: '1' },
			],
		},
	},
	{
		name: 'drop-zone',
		element: { $type: 'drop-zone', id: 'files', name: 'files', label: 'Files' },
		target: { role: 'presentation', name: '' },
		inside: { keyboard: [], pointer: [] },
	},
];
