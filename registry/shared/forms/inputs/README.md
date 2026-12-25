# Form input elements

The field components that `shadcn add` copies into your app, shared by the Base UI, Radix and React Aria ports. A port replaces the ones it has to wrap differently.

## Available input elements

| `$type`                     | Field                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `input`                     | Text input (`inputType`: `text`, `email`, `password`, `url`, `tel`, `search`, `date`) |
| `textarea`                  | Multi-line text                                                                       |
| `number`                    | Number with `min`, `max` and `step`                                                   |
| `masked-input`              | Fixed-width code formatted by a pattern                                               |
| `input-otp`                 | One-time code                                                                         |
| `phone-input`               | Phone number with a country picker                                                    |
| `select`, `combobox`        | One choice, or several with `multiple`                                                |
| `radio`                     | One choice from a group                                                               |
| `checkbox`, `switch`        | A boolean                                                                             |
| `checkbox-group`            | Several choices from a group                                                          |
| `slider`                    | A number on a range                                                                   |
| `date`, `date-range`        | A date or a range of dates from a calendar                                            |
| `drop-zone`                 | Files                                                                                 |
| `fieldSet`, `arrayElements` | A group of fields, or rows of them                                                    |

## Component Structure

Each component follows a consistent 3-file pattern:

- `form-[name].types.ts` - the props type of the component, and a re-export of its schema and types from `@schema-engine/forms/default-elements` (`date` and `date-range` keep their own Zod schemas)
- `form-[name].tsx` - React component implementation
- `form-[name].registration.ts` - Element registration (`defineInput` / `defineStatic`); an input declares the value its control writes with `value` (the `xFieldValue` function of its types file)

## Native and controlled fields

`Input` and `Textarea` render native controls, so they bind with `useFormField(config)` and are uncontrolled: they spread `fieldProps`, take `defaultValue`, and the form reads, writes back and validates the browser's own `validity`. Every field that wraps a Radix, Base UI or react-aria component takes only `value` and `onChange` props, so it binds with `useFormField(config, { controlled: true })`. The array shell reads no value, so a keystroke in a row does not render it. Every field spreads the `focusProps` of `useFormField` once, on its root (`FieldGroup` takes them as `focusProps`, `FieldGroupRoot` as its `onFocus` and `onBlur`), never on each control: the root holds the field's controls and the popups it renders, so the form hears one focus and one blur per visit and `validationMode: 'onBlur'` validates when the user leaves the field, not while they open a select. The element's own `onFocus` and `onBlur` props are called once per visit too.

Every id a field writes starts from `fieldProps.id`, such as the label of a group, an option of a list or the error a part of the control names: it is the config's `id`, or one React generates when the config has none. A field reads no `config.id`: the renderer gives it the same id, but its type says a config may leave it out.

`Dropzone` puts the `id`, `ref`, `aria-invalid` and `aria-describedby` of `fieldProps` on its button, the one element of the zone that takes focus and a labelable one: the label's `for` binds it, so pressing the label focuses the zone and the label names it, and `setFocus` and a failed submit focus it. The text the zone shows (the instructions or the chosen files) describes it, after the field's own `aria-describedby`, when it has an `id` a label binds; without one, that text is its name. The button is a `button` to assistive technology, found by role with the label in its name: react-dropzone's `getRootProps` would give it `role="presentation"`, so the zone passes `role: 'button'`. The zone's file input takes none of them: it sits beside the button, which holds no other control, and is hidden from assistive technology.

## Description and error

`useFormField` writes the ids of the field's description and error into the control's `aria-describedby` (`<id>-description` while the config has a `description`, `<id>-error` while there is an error) and returns the same ids as `descriptionProps` and `errorProps`. `FieldGroup` and `FieldHint` take both and give them to the elements that show the texts, so the control's accessible description is the description and the error and `aria-describedby` never names a missing element. An element that renders no `FieldGroup` passes them to `FieldHint` itself. With the default `display="alternate"` the error replaces the description on screen: the description stays in the document, hidden, so its id still resolves. An element passes `fieldProps['aria-describedby']` to the one control a screen reader lands on; the group of a `CheckboxGroup` and a `RadioGroup` take it, as do the input of a `Combobox`, the input of a `NumberField` (the root of React Aria's) and the thumb of a slider. `fieldProps['aria-invalid']` goes to the same element, so the control the error describes also says it is invalid (`aria-invalid="true"` while there is an error): the group of a `RadioGroup` carries it (the `radiogroup` role takes `aria-invalid`), and in a `CheckboxGroup` each checkbox does, because the `group` role takes no `aria-invalid`, so the attribute would not be announced on the group (Forms Radiant puts it on the group element for both). React Aria's components take it as `isInvalid` (checkbox, switch, radio group, number field, combobox and the thumb of a slider). The React Aria `Select` takes `isInvalid` too and, by React Aria's design, says it with `data-invalid` on its root, not with `aria-invalid` on its trigger button.

A label names the one control it is bound to with `for`: `FieldGroup` points it at the control's `id`, so that id has to exist (the Radix combobox primitive takes the `id` of its root for its trigger or chips input). A `CheckboxGroup` and a `RadioGroup` are named, not focused, by their label, which has no `for` (it would point at a `div`, which no label labels): the label takes the id `<id>-label` and the group `aria-labelledby` that id, so the group's accessible name is the label's text. The array element does the same: its label (the `name` when it has no `label`, visually hidden) takes the id `<id>-label`, and the `group` that holds its rows and its add button takes `aria-labelledby` that id. That group also takes `fieldProps['aria-describedby']`, and the array passes `descriptionProps` and `errorProps` to its `FieldHint`, so a `minItems` error and the description are read with the array. The group carries no `aria-invalid`: the `group` role takes none, and the rows are fields of their own, valid while the array's count is not, so the error reaches the group through `aria-describedby` and its `role="alert"` text. A React Aria `Select` and `Slider` name their control from their own value or thumb, so the `<label for>` does not reach it: `FieldGroup` takes `labelId` (`<id>-label`), and the React Aria select passes it as `aria-labelledby` to `Select`, which React Aria joins with the select's value, so the trigger's name is the value followed by the label (for example "Select an item Fruit") and React Aria logs no missing-label warning. React Aria's slider names its thumb by the slider's own `Label` slot or, without one, by the slider's group, so the React Aria slider primitive, whose label sits outside the slider, sets the slider's `aria-label` to the label's text: an `aria-labelledby` on the slider stays on that group, whose own `aria-labelledby` the accessible name does not follow, so the thumb would be named by its value alone. The React Aria slider's label has no `for` either, as it would name the slider's root `div`, which no label labels, and React Aria gives the thumb's input an id of its own that no prop sets: the slider is named, not focused, by its label. The slider field is one shared file over a `slider` primitive per port, which renders its library's own parts because shadcn's `slider` passes nothing to its thumbs. The thumb takes the field's `ref`, the description and the invalid state in all three; in the Radix port it also takes the label's id and the read-only state, and in the Base UI port the root takes the label's id, which names the thumb, and the `Field.Root` around it marks the thumb invalid. Base UI and Radix hide a thumb until they have placed it, so a focus asked for before that (`autoFocus`, or `setFocus` in the commit that shows the field) is given when the thumb is shown. The description conformance suite checks that every element's control is named by its label and that no label's `for` names an element no label labels.

What opens a popup is named from the app's own text. The Base UI and Radix combobox take the label's id as `labelId` on `ComboboxInput` and `ComboboxChips`, which names the button of the list (React Aria names its own), and on `ComboboxContent`, which names the list and, in the Radix port, the popup dialog; the inputs of the Base UI combobox are also named with `aria-labelledby`, since its open popup hides the label around them. A date and date range popover is named by its trigger, so by the label. The phone country button and list take `labels.country` of `react-phone-number-input`, and the field's label (`PhoneInput`'s `fieldLabel`) when custom `labels` omit it.

## Several choices in a list

A multiple `select` and a multiple `combobox` say which options are chosen. The multiple select is a multiselectable listbox whose chosen options are `aria-selected`, and it stays open over picks: Base UI's and React Aria's selects do it themselves, and the Radix `multiple-select` primitive does it over Radix's single-choice select. In the Radix combobox a chosen option is `aria-checked`: cmdk keeps `aria-selected` for the highlighted option and reads it back to move and pick by keyboard, so it cannot mean chosen there, and the list is not `aria-multiselectable`, which would have the highlighted option announced as chosen and the chosen ones as not. Base UI's select does not name its list, and `ui/select` passes it no props, so that list is named in the Radix and React Aria ports only.

## Read-only fields

`readOnly: true` keeps the value from the user while the field stays focusable, in the tab order, submitted and validated; it never sets `disabled`. `useFormField` puts `readOnly` and `aria-readonly` in `fieldProps`, and a controlled field's `onChange` ignores every write while the field is read-only or disabled, so every controlled field here keeps its value whatever its `ui` component does with the props. Each passes the element's own `onChange` to `useFormField`, so a field the user cannot change does not call it either. A select or combobox that turns disabled or read-only while its list is open closes it. On top of that:

- `Input`, `Textarea`, `MaskedInput`, `InputOTP`, `NumberField` and the phone number take the DOM's `readOnly` (the number field passes it to Base UI's `readOnly` or React Aria's `isReadOnly`, so its steppers do nothing).
- `Select` (single and multiple), `Radio`, `Checkbox`, `Switch` and the Radix slider take `fieldProps`, so `aria-readonly` lands where the `ui` component puts its props: the select trigger, the radio group, the checkbox and the switch, and in the Radix port the slider's thumb. A Base UI slider has no way to say it is read-only (its thumb's input takes no `aria-readonly`), so it only keeps its value. `CheckboxGroup` puts `readOnly` and `aria-readonly` on each checkbox. A read-only select still opens its list and a pick changes nothing; a chip's remove button is `aria-disabled`.
- `Combobox` hands `readOnly` to its root: Base UI's combobox takes it natively, the Radix primitive keeps its popup closed and puts `aria-readonly` on its trigger, and React Aria's takes `isReadOnly`.
- `DatePicker` and `DateRangePicker` keep the calendar closed, the phone input keeps its country list closed, and `Dropzone` opens no file chooser and takes no drop.
- The React Aria overlays pass `isReadOnly` to React Aria's checkbox, switch, radio group, checkbox group and combobox. React Aria's select has no read-only state, so its wrapper refuses the change: the select opens its list and a pick changes nothing. Its slider has none either, so it only keeps its value and does not say it is read-only.

## Dates and files

`DatePicker` and `DateRangePicker` import the `calendar` of the app's own shadcn install (`@/components/ui/calendar`); the date picker item lists it as a registry dependency and ships no calendar of its own. The repository type-checks them against, and its browser tests and Storybook render, the copy in `packages/forms-react/.storybook/ui/calendar.tsx`, which is shadcn's. The segments of the range's From and To are empty while the field has no value, and a date can be typed into them one segment at a time.

`FormDropZone` shows the reason of a file its zone refuses (`maxSize`, `minSize`, `accept`, `maxFiles`) as the field's error, with `aria-invalid` and `aria-describedby` on the zone, for as long as the field holds the value it was refused against: a later selection, a reset to another value or a value set from code ends it (a reset of an empty field to empty does not). A form error of the field, such as a required file after a failed submit, shows instead. A refusal is not a validation error: the value stays as it was and nothing blocks a submit. Of a selection with some refused files the zone still takes the others, except when it holds more files than `maxFiles`, which are all refused. The React Aria zone checks `accept` and the size bounds in code, for a drop and for the file chooser.

## Quick Start

### Import Elements

```typescript
// `schema-form` installs this barrel. A single item has none: import from its `form-<name>.registration` file.
import {
	InputElementRegistration,
	TextareaElementRegistration,
	SelectElementRegistration,
	CheckboxElementRegistration,
	RadioElementRegistration,
	SwitchElementRegistration,
	NumberElementRegistration,
	SliderElementRegistration,
	CheckboxGroupElementRegistration,
	InputOTPElementRegistration,
} from '@/components/schema-engine/forms/inputs';
```

### Register in Form Engine

```typescript
import { createFormEngine } from '@schema-engine/forms';

const engine = createFormEngine({
	elements: [
		InputElementRegistration,
		TextareaElementRegistration,
		SelectElementRegistration,
		CheckboxElementRegistration,
		RadioElementRegistration,
		SwitchElementRegistration,
		NumberElementRegistration,
		SliderElementRegistration,
		CheckboxGroupElementRegistration,
		InputOTPElementRegistration,
	],
});
```

### Use in Form Configuration

```typescript
const formConfig = {
	id: 'contact',
	steps: [
		{
			id: 'details',
			title: 'Details',
			elements: [
				{
					$type: 'input',
					name: 'email',
					label: 'Email Address',
					inputType: 'email',
					placeholder: 'Enter your email',
					rules: [{ $type: 'required', message: 'Email is required' }],
				},
				{
					$type: 'textarea',
					name: 'message',
					label: 'Message',
					placeholder: 'Enter your message',
					rows: 5,
				},
				{
					$type: 'select',
					name: 'country',
					label: 'Country',
					options: [
						{ value: 'us', label: 'United States' },
						{ value: 'ca', label: 'Canada' },
						{ value: 'uk', label: 'United Kingdom' },
					],
				},
				{
					$type: 'checkbox-group',
					name: 'interests',
					label: 'Interests',
					options: [
						{ value: 'sports', label: 'Sports' },
						{ value: 'music', label: 'Music' },
						{ value: 'reading', label: 'Reading' },
					],
				},
				{
					$type: 'slider',
					name: 'rating',
					label: 'Rating',
					min: 0,
					max: 10,
					step: 1,
				},
				{
					$type: 'input-otp',
					name: 'otp',
					label: 'Verification Code',
					length: 6,
				},
			],
		},
	],
};
```

## Common Configuration Options

### Input Field

```typescript
{
	$type: 'input',
	name: 'fieldName',
	label: 'Field Label',
	inputType: 'text', // text, email, password, url, tel, search, date
	placeholder: 'Enter value...',
	disabled: false,
	autoComplete: 'off',
	autoFocus: false,
	spellCheck: true,
	rules: [...], // Validation rules
}
```

### Textarea Field

```typescript
{
	$type: 'textarea',
	name: 'fieldName',
	label: 'Field Label',
	rows: 5,
	cols: 40,
	resize: 'both', // none, both, horizontal, vertical
	placeholder: 'Enter text...',
	spellCheck: true,
	wrap: 'soft', // hard, soft
}
```

### Choice options

The options of `radio`, `checkbox-group`, `select` and `combobox` take `value`, `label`, an optional `disabled` and an optional `description`. The description renders after the label, linked by `aria-describedby` to the option (its radio or checkbox, or its listbox option in a `select` or `combobox`, whose trigger or input shows the label only), so the label alone stays the option's name. The Radix port's combobox primitive renders its own option list, which leaves the description out.

A control shows as chosen the option spelled like the value, `1` beside an option of `'1'`, as a native control does,
while the form takes only the value an option declares. Options bound to a derivation change under a value. In
`checkbox-group`, and `select` and `combobox` with `multiple`, a pick writes each choice as its option declares it.
Made while the list is `ready`, as a list written in the document always is, it also leaves out a value no enabled
option is spelled like. While the list is `pending`, `idle` or an `error`, a pick keeps those values, and the Remove
button of a `select` or `combobox` chip whose option is disabled is disabled.

### Select Field

```typescript
{
	$type: 'select',
	name: 'fieldName',
	label: 'Choose Option',
	options: [
		{ value: 'opt1', label: 'Option 1', disabled: false },
		{ value: 'opt2', label: 'Option 2' },
	],
	placeholder: 'Select...',
}
```

`select` takes one value, or a list of them with `multiple: true`, shown as chips in its trigger; picking a chosen
option again in the list deselects it.

### Radio Field

```typescript
{
	$type: 'radio',
	name: 'fieldName',
	label: 'Choose One',
	options: [
		{ value: 'opt1', label: 'Option 1', description: 'Shown under the label' },
		{ value: 'opt2', label: 'Option 2' },
	],
	orientation: 'vertical', // vertical, horizontal
}
```

### Checkbox Group

```typescript
{
	$type: 'checkbox-group',
	name: 'fieldName',
	label: 'Select Multiple',
	options: [
		{ value: 'opt1', label: 'Option 1' },
		{ value: 'opt2', label: 'Option 2' },
	],
	orientation: 'vertical', // vertical, horizontal
}
```

### Slider Field

```typescript
{
	$type: 'slider',
	name: 'fieldName',
	label: 'Select Range',
	min: 0,
	max: 100,
	step: 1,
	orientation: 'horizontal', // horizontal, vertical
}
```

### Input OTP

```typescript
{
	$type: 'input-otp',
	name: 'fieldName',
	label: 'Enter Code',
	length: 6,
	allowedCharacters: 'numeric', // numeric, alphanumeric
	incompleteMessage: 'Enter all 6 characters', // optional fallback text; a formatIssue words ruleId 'complete-code' first
}
```

The element derives the rule `{ $type: 'minLength', id: 'complete-code', value: length }`, which accepts an empty code or one with every slot filled; a `minLength` rule you write at least as long replaces it, and a shorter one cannot relax it; the value holds at most `length` characters. Headless `validateFormValues` and the renderer apply the same rule.

## Validation

All fields support validation through the `rules` property:

```typescript
{
	$type: 'input',
	name: 'email',
	label: 'Email',
	rules: [
		{ $type: 'required', message: 'Email is required' },
		{ $type: 'email', message: 'Invalid email format' },
		{ $type: 'minLength', value: 5, message: 'Email too short' },
		{ $type: 'maxLength', value: 100, message: 'Email too long' },
	],
}
```

## Styling

Fields support CSS classes and, as an escape hatch, CSS custom properties through `style`
(keys must start with `--`; any other key fails validation):

```typescript
{
	$type: 'input',
	name: 'fieldName',
	label: 'Field',
	style: {
		'--field-gap': '1rem',
	},
	className: 'my-custom-class',
}
```

## Grid Layout

Position fields in a CSS Grid:

```typescript
{
	$type: 'input',
	name: 'firstName',
	label: 'First Name',
	grid: {
		column: '1 / 2',
		row: 'auto',
		justifySelf: 'start',
		alignSelf: 'center',
		responsive: {
			sm: { column: '1 / 3' },
			md: { column: '1 / 2' },
		},
	},
}
```

## Conditional Logic

Show/hide or enable/disable fields based on conditions:

```typescript
{
	$type: 'textarea',
	name: 'otherReason',
	label: 'Please explain',
	constraints: [
		{
			field: 'reason',
			operator: 'equals',
			value: 'other',
			$type: 'show', // show, hide, enable, disable, require
		},
	],
}
```

## Array Elements

Array registrations declare `childPaths: [{ keys: ['elements'], list: true }]` and `containerKind: 'array'` (the copied item spreads
`ArrayElementContract`, which has both); the engine uses the container kind to seed normalized defaults independently of
the widget name.
Add appends `createArrayRowDefault` from `@schema-engine/forms`, the same row
value the Radiant renderer builds. Whether rows are scalar is decided from the
live form values, as in Radiant. A disabled array disables its add and remove
buttons; `FormElement` disables its rows.

## See Also

- [Form elements](../README.md)
- [Form action elements](../actions/README.md)
