# Writing a React widget

Task: add or change a field widget for the React renderer, and test it. A widget is the render function of an element registration; the engine owns the state, so a widget only reads the field's status and hands the user's changes back. Registering it (`defineInput`) is in `forms.md`; the config shape and the container are there too.

Call `useFormField` with the config the widget receives. It returns the field's status (`error`, `warning`, `invalid`, `issue`, `isTouched`, `isDirty`, `isValidating`), `required` and `disabled` (a `require` constraint counts), and the props of the label, the description, the error and the control: `labelProps`, `descriptionProps` (`null` while the config has no `description`), `errorProps` (`null` while there is no text to show), `containerStyles`, `fieldProps` and `focusProps` (see Focus and blur). The label, the description and the error are tied to the control by ids built from `fieldProps.id`: the config's `id`, or one React generates when it has none. Build the ids of the widget's other parts from it too: the `config.id` a rendered field receives is the same, but is typed as optional. The control's `aria-describedby` names the ids of `descriptionProps` and `errorProps`, so spread each on the element that shows its text (`{descriptionProps && <p {...descriptionProps}>{config.description}</p>}`), and keep the description in the document while an error replaces it, hidden, so the id still resolves.

## Uncontrolled or controlled

| The widget renders                                                                           | Call                                         | The field re-renders                                 |
| -------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------- |
| A real `input`, `select` or `textarea` (or a native checkbox, radio, file)                   | `useFormField(config)`                       | For an error, warning or flag; never for a keystroke |
| A component that takes only `value` and `onChange` (Radix, Base UI, a date picker, your own) | `useFormField(config, { controlled: true })` | Whenever the value changes                           |

**Uncontrolled is the default.** The control keeps its own text. Spread `fieldProps` on it (`ref`, `id`, `name`, `required`, `disabled`, `readOnly`, `aria-readonly` when the config is `readOnly`, `aria-invalid`, `aria-describedby`, `onChange`) and give it `defaultValue`, frozen when the field mounts and the server's value while the form hydrates. A checkbox takes `defaultChecked={Boolean(defaultValue)}`, and each radio of a group takes `defaultChecked={defaultValue === option}` with `fieldProps` first and its own `id` after. `fieldText(defaultValue)` makes a string of any default. The form reads what the user did from the control (text from `.value`, a checkbox from `.checked`, a number from `valueAsNumber`, a `select multiple` from its selected options, a file input from its files) and, when the container changes (a reset, `setValue`, a row update), writes it back into the control only if it differs, so the cursor and an IME composition are left alone.

```tsx title="react/text-field.tsx"
import * as z from 'zod/mini';
import { defineInput, BaseFieldSchema } from '@schema-engine/forms';
import { fieldText, useFormField } from '@schema-engine/forms-react/hooks';

const TextFieldSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('text'),
	inputType: z._default(z.enum(['text', 'email']), 'text'),
});

function TextField(config: z.output<typeof TextFieldSchema>) {
	const { defaultValue, error, fieldProps, focusProps, labelProps, errorProps } = useFormField(config);
	return (
		<div>
			<label {...labelProps}>{config.label}</label>
			<input {...fieldProps} {...focusProps} type={config.inputType} defaultValue={fieldText(defaultValue)} />
			{errorProps && <p {...errorProps}>{error}</p>}
		</div>
	);
}

export const textFieldRegistration = defineInput({
	$type: 'text',
	schema: TextFieldSchema,
	metadata: { name: 'Text', category: 'input' },
	value: () => z.string(),
	render: TextField,
});
```

**Controlled** adds `value` and `onChange(value)`. `fieldProps` has no change handler, and its `ref` still serves focus. A controlled widget that is not a native control puts `ref` where focus should land and `focusProps` on its root. When nothing at its root takes focus, such as the segments of a date picker or the thumb of a slider, it puts `ref` on the root and passes `useFormField(config, { controlled: true, focus })`: whenever the form moves focus into the field (`setFocus`, a failed submit or step, a new row) it calls `focus(root)` instead of focusing the root, which only places the field in document order, as in `focus: (root) => root.querySelector<HTMLElement>('[role=spinbutton]')?.focus()`. `focus` must move focus before it returns, or the form reports that focus as the user's.

**Read-only.** A `readOnly` config means the user cannot change the value, while the field stays focusable, submitted and validated: never turn it into `disabled`. A native text control honours the `readOnly` of `fieldProps`. A controlled field's `onChange` ignores every write while the config is `readOnly` or `disabled`, so a widget that only calls `onChange`, like the rating below, keeps its value with no code of its own; code still writes it (`setValue`, a reset). The element's own `onChange` goes in the options, `useFormField(config, { controlled: true, onChange })`: it hears each value written, and nothing for an ignored write or for a list the field already holds (it does hear a single value the field already holds). Put `fieldProps` (which carries `aria-readonly`) on the element whose role takes it, such as a `checkbox`, `radiogroup`, `combobox` or `slider`, and when the component has a read-only prop of its own (React Aria's `isReadOnly`, Base UI's `readOnly`) pass `fieldProps.readOnly` to it, so it also refuses the change itself. A widget with a popup it cannot use read-only (a calendar, a file chooser) keeps it closed.

```tsx title="react/rating-field.tsx"
import * as z from 'zod/mini';
import { defineInput, BaseFieldSchema } from '@schema-engine/forms';
import { useFormField } from '@schema-engine/forms-react/hooks';

const RatingFieldSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('rating'),
	max: z._default(z.number().check(z.int(), z.positive()), 5),
});

function StarRating(props: { value: number; max: number; onChange: (value: number) => void }) {
	return Array.from({ length: props.max }, (_, index) => (
		<button
			key={index}
			type="button"
			aria-pressed={props.value === index + 1}
			aria-label={`${index + 1} stars`}
			onClick={() => props.onChange(index + 1)}
		>
			{index + 1}
		</button>
	));
}

function RatingField(config: z.output<typeof RatingFieldSchema>) {
	const { value, onChange, focusProps, fieldProps, labelProps } = useFormField(config, { controlled: true });
	const { ref, 'aria-invalid': invalid } = fieldProps;
	return (
		<fieldset ref={ref} aria-invalid={invalid} {...focusProps}>
			<legend id={labelProps.htmlFor}>{config.label}</legend>
			<StarRating value={Number(value) || 0} max={config.max} onChange={onChange} />
		</fieldset>
	);
}

export const ratingFieldRegistration = defineInput({
	$type: 'rating',
	schema: RatingFieldSchema,
	metadata: { name: 'Rating', category: 'input' },
	value: (config) => z.number().check(z.int(), z.gte(1), z.lte(config.max)),
	render: RatingField,
});
```

## Focus and blur

Spread one `focusProps` per field, never nested inside another field's, on the element that holds the field's controls, in both modes: the control itself when there is one, the group, fieldset or field root when there are several, such as the checkboxes of a group, a select with its list or a date range with its inputs. It reports one focus and one blur per visit: a move of focus inside that element, or into a popup the field renders in a portal, is neither, so `validationMode: 'onBlur'` and `'onTouched'` validate when the user leaves the field and not while they choose in it. Do not spread it on one part of the field only (focus moving into a popup outside that part is a leave) and do not leave it off (the field reports no visit and is never blurred). A window or tab focus loss is not a leave: tabbing away and back is one visit. The container keeps the value at focus and reports a commit when the user leaves the field changed, which is what a `field_commit` action answers; a field that unmounts while the user is in it tells the container it was left, even when its widget never forwards `fieldProps.ref`; `useFormField(config, { onFocus, onBlur })` also tells your own code, once per visit.

Neither `fieldProps` nor `{ controlled: true }` carries a blur handler. A group of several inputs, such as radios, takes it once on the group element (`<div role="radiogroup" {...focusProps}>`) and keeps `fieldProps` on each input, as the rating above puts it on its fieldset; on each input instead, a move from one input to the next is a blur.

## Native facts

What a control says about its own value reaches the container as a native fact, and it counts in `validate` and `checkValidity`. A native `input`, `select` or `textarea` contributes one by default: its `validity` (`valueMissing`, `typeMismatch`, `tooShort`, ...), reported from the element `fieldProps.ref` lands on, after each change, on blur and after each render, in both modes. A controlled `onChange` that keeps the value, such as the text of a date that is not complete yet, is read at once, as an uncontrolled change is; one that changes the value is read after the render it causes, so a component that sets its own custom validity in an effect (React Aria with `validationBehavior="native"`) is read for the new value. To contribute none, put `ref` on a wrapper that is not a native control (focus still works, as in the rating above), or leave the constraint attributes (`required`, `min`, `pattern`, a typed `type`) off the control. A fact follows the form's validation timing, and the rule's error wins the display when both fail.

## Registering the widget

Register the widget with `defineInput` (`forms.md`) and pass it to `createFormEngine({ elements })`. The engine of this package is the one the profile form below renders with; replacing a packaged widget is the same registration under the same `$type`, listed after it, because the last one wins.

## Testing a widget

Test a widget through the real renderer and the form's own container, not a copy of them. A widget test covers four things: an uncontrolled widget renders zero times per keystroke once dirty, `reset` and `setValue` write back into the control, the error is shown and announced (`aria-invalid`, `aria-describedby` and the alert), and a native control's fact blocks the check. It runs under Testing Library in a browser project.

```tsx title="react/text-field.test.tsx"
import { Profiler, useEffect, type ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormRenderer } from '@schema-engine/forms-react';
import { useFormContext, useFormField } from '@schema-engine/forms-react/hooks';
import { engine } from './engine';
import { EmailPreview, ResetButton } from './hooks';
import { profile, ProfileForm } from './profile-form';

let form: ReturnType<typeof useFormContext>;
let emailIssue: ReturnType<typeof useFormField>['issue'];

function Probe() {
	const context = useFormContext();
	const email = useFormField('email');
	useEffect(() => {
		form = context;
		emailIssue = email.issue;
	});
	return null;
}

function mount(defaultValues: Record<string, unknown> = {}, extras: ReactNode = null) {
	const onRender = vi.fn();
	render(
		<Profiler id="form" onRender={onRender}>
			<FormRenderer engine={engine} config={profile} defaultValues={defaultValues}>
				<Probe />
				{extras}
			</FormRenderer>
		</Profiler>,
	);
	return { onRender, input: screen.getByRole('textbox', { name: 'Email' }) };
}

test('typing renders the field zero times once it is dirty', async () => {
	const { onRender, input } = mount();

	await userEvent.type(input, 'a');
	const afterFirst = onRender.mock.calls.length;
	await userEvent.type(input, 'bc');

	expect(onRender).toHaveBeenCalledTimes(afterFirst);
	expect(form.getValues().email).toBe('abc');
});

test('reset and setValue in code write back into the control', async () => {
	const { input } = mount({ email: 'start@example.com' });

	await userEvent.type(input, 'x');
	act(() => form.reset());
	expect(input).toHaveValue('start@example.com');

	act(() => form.setValue('email', 'code@example.com'));
	expect(input).toHaveValue('code@example.com');
});

test('the error is shown, announced, and gone once the value is fixed', async () => {
	const { input } = mount();

	await act(() => form.validate());
	const alert = screen.getByRole('alert');
	expect(alert).toHaveTextContent('Email is required');
	expect(input).toHaveAttribute('aria-invalid', 'true');
	expect(input).toHaveAttribute('aria-describedby', alert.id);

	await userEvent.type(input, 'ada@example.com');
	expect(screen.queryByRole('alert')).toBeNull();
});

test('a native control reports what the browser says about its value', async () => {
	const { input } = mount();

	await userEvent.type(input, 'not an email');
	const result = await act(() => form.validate(['email']));

	expect(result).toEqual({ outcome: 'invalid' });
	expect(screen.getByRole('alert')).toBeInTheDocument();
	expect(emailIssue?.all).toContainEqual(expect.objectContaining({ type: 'typeMismatch', source: 'native' }));
});

test('a controlled component writes through onChange and follows setValue', async () => {
	mount();

	await userEvent.click(screen.getByRole('button', { name: '3 stars' }));
	expect(form.getValues().stars).toBe(3);

	act(() => form.setValue('stars', 5));
	expect(screen.getByRole('button', { name: '5 stars' })).toHaveAttribute('aria-pressed', 'true');
});

test('useWatch follows a value and useFormContext resets the form', async () => {
	const { input } = mount(
		{},
		<>
			<EmailPreview />
			<ResetButton />
		</>,
	);

	await userEvent.type(input, 'ada@example.com');
	expect(screen.getByRole('status')).toHaveTextContent('ada@example.com');

	await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
	expect(input).toHaveValue('');
	expect(screen.getByRole('status')).toHaveTextContent('');
});

test('the form renders its fields and the children it is given', () => {
	render(<ProfileForm />);

	expect(screen.getByRole('textbox', { name: 'Email' })).toBeInTheDocument();
	expect(screen.getByRole('group')).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
});
```

Save your copy as `text-field.test.tsx`.
