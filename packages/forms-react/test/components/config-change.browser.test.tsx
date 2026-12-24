import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { cdp, userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import {
	BaseFieldSchema,
	createFormEngine,
	defineDerivation,
	defineInput,
	type BuilderActionRuntimeContext,
	type FormRuntime,
} from '@schema-engine/forms';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';
import { FieldSetRegistration } from '@/components/schema-engine/forms/inputs/form-fieldset.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { TextareaElementRegistration } from '@/components/schema-engine/forms/inputs/form-textarea.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { WizardRecipe } from '@/components/schema-engine/forms/recipes/registrations/wizard';
import { FormRenderer } from '@/components/internals/form-renderer';
import { fieldText, useFormField, useFormRuntime } from '@/hooks';

const dispatched: BuilderActionRuntimeContext[] = [];
const visits: string[] = [];

/** A native select that keeps its own value, as an application writes one. */
const nativeSelect = defineInput({
	$type: 'native-select',
	metadata: { name: 'Native select', category: 'input' },
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('native-select'),
		options: z.array(z.object({ value: z.string(), label: z.string() })),
	}),
	value: ({ options }) => z.enum(options.map(({ value }) => value)),
	render: function NativeSelect(config) {
		const { defaultValue, fieldProps, focusProps, labelProps } = useFormField(config);
		return (
			<div {...focusProps}>
				<label {...labelProps}>{config.label}</label>
				<select {...fieldProps} defaultValue={fieldText(defaultValue)}>
					{config.options.map(({ value, label }) => (
						<option key={value} value={value}>
							{label}
						</option>
					))}
				</select>
			</div>
		);
	},
});

/** A controlled field with state of its own, which only a component that stays mounted keeps. */
const noted = defineInput({
	$type: 'noted',
	metadata: { name: 'Noted', category: 'input' },
	schema: z.extend(BaseFieldSchema, { $type: z.literal('noted') }),
	value: () => z.string(),
	render: function Noted(config) {
		const { value, onChange, fieldProps, focusProps } = useFormField<string>(config, { controlled: true });
		const [open, setOpen] = useState(false);
		useEffect(() => {
			visits.push(`mounted ${config.name}`);
		}, [config.name]);
		return (
			<div {...focusProps}>
				<input
					{...fieldProps}
					aria-label={config.label}
					value={fieldText(value)}
					onChange={(event) => onChange(event.target.value)}
				/>
				<button type="button" onClick={() => setOpen(true)}>
					Open the note
				</button>
				{open && <p>The note</p>}
			</div>
		);
	},
});

const tracked = defineInput({
	$type: 'tracked',
	metadata: { name: 'Tracked', category: 'input' },
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('tracked'),
		hint: z.optional(z.string()),
	}),
	bindable: ['hint'],
	value: () => z.string(),
	render: function Tracked(config) {
		const { defaultValue, error, fieldProps, focusProps } = useFormField(config, {
			onFocus: () => visits.push(`focus ${config.name}`),
			onBlur: () => visits.push(`blur ${config.name}`),
		});
		return (
			<div {...focusProps}>
				<input {...fieldProps} aria-label={config.label} defaultValue={fieldText(defaultValue)} />
				<p>{config.hint}</p>
				{error && <p role="alert">{error}</p>}
			</div>
		);
	},
});

const elements = [
	ArrayElementRegistration,
	FieldSetRegistration,
	InputElementRegistration,
	SelectElementRegistration,
	TextareaElementRegistration,
	SubmitButtonElementRegistration,
	nativeSelect,
	noted,
	tracked,
];

const createEngine = () =>
	createFormEngine({
		elements,
		recipes: [WizardRecipe],
		derivations: [
			defineDerivation({
				$type: 'greeting',
				metadata: { name: 'Greeting' },
				schema: z.strictObject({}),
				input: z.strictObject({ name: z.string() }),
				output: z.string(),
				derive: ({ inputs }) => `Hello ${inputs.name}`,
			}),
		],
		actions: [
			{
				$type: 'record',
				schema: z.object({}),
				metadata: { name: 'Record' },
				execute: async (context: BuilderActionRuntimeContext) => {
					dispatched.push(context);
					return { success: true };
				},
			},
		],
	});
const engine = createEngine();

type Element = Record<string, unknown> & { $type: string };
type Form = Parameters<typeof engine.validateForm>[0];

const city = { $type: 'input', id: 'city', name: 'city', label: 'City' };
const pace = {
	$type: 'input',
	id: 'pace',
	name: 'pace',
	label: 'Pace',
};
const form = (list: Element[], extra: Record<string, unknown> = {}) =>
	engine.validateForm({ id: 'trip', steps: [{ id: 'main', title: 'Trip', elements: list }], ...extra } as Form);

const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const seen = (trigger: string) => dispatched.filter((context) => context.trigger === trigger);

/** Enters `control` and types into it, as a visitor does. */
async function typeIn(control: HTMLElement, text: string) {
	await userEvent.click(control);
	await userEvent.keyboard(text);
}

function expectUndisturbed(control: HTMLInputElement, text: string) {
	expect(control.isConnected).toBe(true);
	expect(document.activeElement).toBe(control);
	expect(control.value).toBe(text);
	expect([control.selectionStart, control.selectionEnd]).toEqual([text.length, text.length]);
}

describe.each([
	{ mode: 'StrictMode', wrap: (children: ReactNode) => <StrictMode>{children}</StrictMode> },
	{ mode: 'no StrictMode', wrap: (children: ReactNode) => children },
])('a new config in $mode', ({ wrap }) => {
	const show = (config: ReturnType<typeof form>, key?: string) =>
		wrap(<FormRenderer key={key} engine={engine} config={config} />);

	test('a field that survives a new config keeps its element', async () => {
		const view = render(show(form([city])));
		const input = field('City');
		await typeIn(input, 'Lisb');

		view.rerender(show(form([city, pace])));

		expectUndisturbed(input, 'Lisb');
		await userEvent.keyboard('on');
		expect(field('City')).toBe(input);
		expect(input).toHaveValue('Lisbon');
		expect(field('Pace')).toBeVisible();
	});

	test('a field that is gone or changed its type is replaced', async () => {
		const view = render(show(form([city, pace])));
		const input = field('City');
		await typeIn(input, 'Lisb');

		view.rerender(
			show(
				form([
					{
						...city,
						$type: 'native-select',
						defaultValue: 'porto',
						options: [
							{ value: 'lisbon', label: 'Lisbon' },
							{ value: 'porto', label: 'Porto' },
						],
					},
				]),
			),
		);

		expect(input.isConnected).toBe(false);
		expect(screen.getByRole('combobox', { name: 'City' })).toHaveValue('porto');
		expect(screen.queryByRole('textbox', { name: 'Pace' })).toBeNull();
	});

	test('a new default shows in a field nobody changed', () => {
		const view = render(show(form([{ ...city, defaultValue: 'Porto' }])));
		const input = field('City');
		expect(input).toHaveValue('Porto');

		view.rerender(show(form([{ ...city, defaultValue: 'Lisbon' }])));

		expect(field('City')).toBe(input);
		expect(input).toHaveValue('Lisbon');
	});

	test('a key still starts a fresh form', async () => {
		const view = render(show(form([city]), 'first'));
		await typeIn(field('City'), 'Lisb');

		view.rerender(show(form([{ ...city, defaultValue: 'Porto' }]), 'second'));

		expect(field('City')).toHaveValue('Porto');
	});

	test('a form streamed field by field never interrupts the typing, and submits every value', async () => {
		const onSubmit = vi.fn();
		const send = { $type: 'submit', id: 'send', name: 'send', label: 'Send' };
		const list = [
			city,
			{ ...pace, defaultValue: 'slow' },
			{ ...city, id: 'reason', name: 'reason', label: 'Reason' },
			{ $type: 'textarea', id: 'notes', name: 'notes', label: 'Notes', defaultValue: 'none' },
		];
		const streamed = (count: number) =>
			wrap(<FormRenderer engine={engine} config={form([...list.slice(0, count), send])} onSubmit={onSubmit} />);
		const view = render(streamed(1));
		const input = field('City');
		await userEvent.click(input);

		let typed = '';
		for (const count of [1, 2, 3, 4]) {
			view.rerender(streamed(count));
			expectUndisturbed(input, typed);
			await userEvent.keyboard('ab');
			typed += 'ab';
			expectUndisturbed(input, typed);
		}
		await userEvent.fill(field('Reason'), 'rest');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await waitFor(() =>
			expect(onSubmit.mock.calls.map(([values]) => values)).toEqual([
				{ city: 'abababab', pace: 'slow', reason: 'rest', notes: 'none' },
			]),
		);
	});

	test('onChange, form_change and form_mount report a new config once', async () => {
		dispatched.length = 0;
		const onChange = vi.fn();
		const actions = [{ $type: 'record', id: 'record', triggers: ['form_change', 'form_mount', 'form_unmount'] }];
		const page = (list: Element[]) =>
			wrap(<FormRenderer engine={engine} config={form(list, { actions })} onChange={onChange} />);
		const view = render(page([city]));
		await waitFor(() => expect(seen('form_mount').length).toBeGreaterThan(0));
		await new Promise((resolve) => setTimeout(resolve, 20));
		dispatched.length = 0;

		view.rerender(page([city, { ...pace, defaultValue: 'slow' }]));

		await waitFor(() => expect(seen('form_change').map(({ changed }) => changed)).toEqual([['pace']]));
		expect(onChange.mock.calls).toEqual([[{ pace: 'slow' }]]);
		expect(seen('form_mount')).toHaveLength(1);
		expect(seen('form_unmount')).toHaveLength(1);
	});
});

describe('what a surviving field keeps', () => {
	const show = (config: ReturnType<typeof form>) => <FormRenderer engine={engine} config={config} />;

	test.each([
		{ change: 'inserted before', before: [city], after: [pace, city] },
		{ change: 'removed before', before: [pace, city], after: [city] },
		{ change: 'moved after', before: [pace, city], after: [city, pace] },
		{ change: 'moved before', before: [city, pace], after: [pace, city] },
	])('its element, focus and visit when a field is $change it', async ({ before, after }) => {
		visits.length = 0;
		const watch = (list: Element[]) => form(list.map((element) => ({ ...element, $type: 'tracked' })));
		const view = render(show(watch(before)));
		const input = field('City');
		await typeIn(input, 'Lisb');

		view.rerender(show(watch(after)));

		expectUndisturbed(input, 'Lisb');
		await userEvent.keyboard('on');
		expect(input).toHaveValue('Lisbon');
		expect(visits).toEqual(['focus city']);
	});

	test('its element when neither it nor what is inserted before it has an id', async () => {
		const bare = (element: Element) => ({ ...element, id: undefined });
		const view = render(show(form([bare(city)])));
		const input = document.querySelector<HTMLInputElement>('input[name="city"]')!;
		await typeIn(input, 'Lisb');

		view.rerender(show(form([bare(pace), bare(city)])));

		expect(document.querySelector('input[name="city"]')).toBe(input);
		expectUndisturbed(input, 'Lisb');
	});

	test('its own element among fields that share a path', async () => {
		const twin = (label: string) => ({ $type: 'tracked', name: 'city', label });
		const error = vi.spyOn(console, 'error');
		const view = render(show(form([twin('First'), twin('Second')])));
		const second = field('Second');

		view.rerender(show(form([pace, twin('First'), twin('Second')])));

		expect(field('Second')).toBe(second);
		expect(error).not.toHaveBeenCalled();
		error.mockRestore();
	});

	test('its element in a row of a list, with the rows the visitor added', async () => {
		const contacts = (children: Element[]) => ({
			$type: 'arrayElements',
			id: 'contacts',
			name: 'contacts',
			label: 'Contacts',
			elements: children,
		});
		const email = { ...city, id: 'email', name: 'email', label: 'Email' };
		const note = { ...city, id: 'note', name: 'note', label: 'Note' };
		const view = render(show(form([contacts([note, email])])));
		await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
		await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
		const second = screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Email' })[1]!;
		await typeIn(second, 'a@b');

		view.rerender(show(form([city, contacts([pace, email, note])])));

		expectUndisturbed(second, 'a@b');
		expect(screen.getAllByRole('textbox', { name: 'Email' })).toHaveLength(2);
		expect(screen.getAllByRole('textbox', { name: 'Pace' })).toHaveLength(2);
	});

	test('its element in a group', async () => {
		const address = (children: Element[]) => ({
			$type: 'fieldSet',
			id: 'address',
			name: 'address',
			legend: 'Address',
			elements: children,
		});
		const view = render(show(form([address([city])])));
		const input = field('City');
		await typeIn(input, 'Lisb');

		view.rerender(show(form([pace, address([{ ...pace, id: 'street', name: 'street' }, city])])));

		expectUndisturbed(input, 'Lisb');
	});

	test('its element in the current step of a wizard whose steps change', async () => {
		const wizard = (...steps: Array<[string, Element[]]>) =>
			engine.validateForm({
				id: 'trip',
				view: { $type: 'wizard' },
				steps: steps.map(([id, list]) => ({ id, title: id, elements: list })),
			} as Form);
		const view = render(show(wizard(['who', [pace]], ['where', [city]])));
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));
		await waitFor(() => expect(field('City')).toBeVisible());
		const input = field('City');
		await typeIn(input, 'Lisb');

		const name = { ...pace, id: 'name', name: 'name' };
		view.rerender(show(wizard(['start', [name]], ['who', [pace]], ['where', [city]], ['end', []])));

		expectUndisturbed(input, 'Lisb');
		expect(field('City')).toBe(input);
	});

	test('the state of a controlled component, whose effects do not run again', async () => {
		visits.length = 0;
		const note = { $type: 'noted', id: 'note', name: 'note', label: 'Note', defaultValue: 'old' };
		const view = render(show(form([note])));
		await userEvent.click(screen.getByRole('button', { name: 'Open the note' }));
		await waitFor(() => expect(screen.getByText('The note')).toBeVisible());

		view.rerender(show(form([city, { ...note, defaultValue: 'new' }])));

		expect(screen.getByText('The note')).toBeVisible();
		expect(field('Note')).toHaveValue('new');
		await typeIn(field('Note'), '!');
		view.rerender(show(form([note])));
		expectUndisturbed(field('Note'), 'new!');
		expect(visits).toEqual(['mounted note']);
	});

	test('its element when one of its props becomes bound to a derivation', async () => {
		const tracks = { ...city, $type: 'tracked' };
		const view = render(show(form([{ ...tracks, hint: 'Where to?' }])));
		const input = field('City');
		await typeIn(input, 'Lisb');

		view.rerender(
			show(
				form([{ ...tracks, hint: { $from: 'hello' } }], {
					derivations: [{ $type: 'greeting', id: 'hello', inputs: { name: 'city' } }],
				}),
			),
		);

		expectUndisturbed(input, 'Lisb');
		expect(screen.getByText('Hello Lisb')).toBeVisible();
	});

	test('its element when the engine changes with the config', async () => {
		const next = createEngine();
		const view = render(show(form([city])));
		const input = field('City');
		await typeIn(input, 'Lisb');

		view.rerender(
			<FormRenderer
				engine={next}
				config={next.validateForm({
					id: 'trip',
					steps: [{ id: 'main', title: 'Trip', elements: [city, pace] }],
				} as Form)}
			/>,
		);

		expectUndisturbed(input, 'Lisb');
		expect(field('Pace')).toBeVisible();
	});

	test('a composition of an input method that is under way', async () => {
		const view = render(show(form([city])));
		const input = field('City');
		await userEvent.click(input);
		const composed: string[] = [];
		for (const type of ['compositionstart', 'compositionend'])
			input.addEventListener(type, () => composed.push(type));
		await cdp().send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
		expect(composed).toEqual(['compositionstart']);

		view.rerender(show(form([pace, city])));
		await cdp().send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
		expect(composed).toEqual(['compositionstart']);
		await cdp().send('Input.insertText', { text: '日本' });

		expect(composed).toEqual(['compositionstart', 'compositionend']);
		expectUndisturbed(input, '日本');
	});
});

describe('what a surviving field takes from the new config', () => {
	const show = (config: ReturnType<typeof form>, runtimes: FormRuntime[] = []) => {
		function Runtime() {
			runtimes.push(useFormRuntime());
			return null;
		}
		return (
			<FormRenderer engine={engine} config={config}>
				<Runtime />
			</FormRenderer>
		);
	};
	const options = (...values: string[]) => values.map((value) => ({ value, label: value }));

	test('its default when the option the visitor chose is gone', async () => {
		const plan = { $type: 'native-select', id: 'plan', name: 'plan', label: 'Plan', defaultValue: 'free' };
		const view = render(show(form([{ ...plan, options: options('free', 'pro', 'team') }])));
		const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Plan' });
		await userEvent.selectOptions(select, 'pro');

		view.rerender(show(form([{ ...plan, options: options('free', 'team') }])));

		expect(screen.getByRole('combobox', { name: 'Plan' })).toBe(select);
		expect(select).toHaveValue('free');
	});

	test('the default of another path when only its id is the same', async () => {
		const runtimes: FormRuntime[] = [];
		const view = render(show(form([city]), runtimes));
		await typeIn(field('City'), 'Lisb');

		view.rerender(show(form([{ ...city, name: 'town', defaultValue: 'Porto' }]), runtimes));

		expect(field('City')).toHaveValue('Porto');
		expect(runtimes.at(-1)!.container.getSnapshot().values).toEqual({ town: 'Porto' });
	});

	test('what the browser says about it, in the new container', async () => {
		const runtimes: FormRuntime[] = [];
		const mail = { ...city, inputType: 'email' };
		const view = render(show(form([mail], { validationMode: 'onBlur' }), runtimes));
		const input = field('City');
		await typeIn(input, 'nobody');

		view.rerender(show(form([mail, pace], { validationMode: 'onBlur' }), runtimes));
		await userEvent.click(field('Pace'));

		await waitFor(() =>
			expect(runtimes.at(-1)!.container.getSnapshot().errors['city']?.all).toMatchObject([
				{ source: 'native', type: 'typeMismatch' },
			]),
		);
	});

	test('its rows, when it is a list that is new, whose field an autofocus enters at once', async () => {
		const row = { ...city, autoFocus: true, rules: [{ $type: 'minLength', value: 9, message: 'Too short' }] };
		const stops = {
			$type: 'arrayElements',
			id: 'stops',
			name: 'stops',
			label: 'Stops',
			elements: [row, { ...pace, id: 'nights', name: 'nights', label: 'Nights' }],
			defaultValue: [{ city: 'Lisbon' }],
		};
		const view = render(show(form([pace], { validationMode: 'onBlur' })));

		view.rerender(show(form([pace, stops], { validationMode: 'onBlur' })));

		const input = field('City');
		expect(input).toHaveValue('Lisbon');
		expect(document.activeElement).toBe(input);
		await userEvent.click(field('Pace'));
		await waitFor(() => expect(screen.getByText('Too short')).toBeVisible());
	});

	test('the write of its new container, and none of the one it left', async () => {
		const runtimes: FormRuntime[] = [];
		const view = render(show(form([city]), runtimes));
		const [first] = runtimes;
		view.rerender(show(form([city, pace]), runtimes));

		runtimes.at(-1)!.container.setValue('city', 'Lisbon');
		expect(field('City')).toHaveValue('Lisbon');
		first!.container.setValue('city', 'Porto');
		expect(field('City')).toHaveValue('Lisbon');
	});
});

describe('a visit that is open when the config changes', () => {
	const watched = { ...city, $type: 'tracked' };
	const actions = [{ $type: 'record', id: 'record', triggers: ['field_focus', 'field_commit'] }];
	const show = (list: Element[]) => (
		<FormRenderer engine={engine} config={form(list, { actions, validationMode: 'onBlur' })} />
	);

	test('goes on: no second focus, and the blur validates and commits against the value on arrival', async () => {
		visits.length = 0;
		dispatched.length = 0;
		const ruled = { ...watched, rules: [{ $type: 'minLength', value: 6, message: 'Too short' }] };
		const view = render(show([{ ...ruled, defaultValue: 'P' }]));
		await userEvent.click(field('City'));
		await userEvent.keyboard('{End}orto');

		view.rerender(show([{ ...ruled, defaultValue: 'P' }, pace]));
		expect(visits).toEqual(['focus city']);
		await userEvent.click(field('Pace'));

		await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too short'));
		expect(visits).toEqual(['focus city', 'blur city']);
		await waitFor(() =>
			expect(seen('field_commit').map((context) => context.field)).toEqual([
				{ path: 'city', value: 'Porto', previous: 'P', valid: false, source: 'user' },
			]),
		);
		expect(seen('field_focus').map((context) => context.field?.path)).toEqual(['city', 'pace']);
	});

	test('ends when its field moves to another step, where it is a new element', async () => {
		const runtimes: FormRuntime[] = [];
		function Runtime() {
			runtimes.push(useFormRuntime());
			return null;
		}
		const page = (...steps: Element[][]) => (
			<FormRenderer
				engine={engine}
				config={engine.validateForm({
					id: 'trip',
					steps: steps.map((list, index) => ({ id: `step-${index}`, title: 'Trip', elements: list })),
				} as Form)}
			>
				<Runtime />
			</FormRenderer>
		);
		const view = render(page([pace, city], []));
		await typeIn(field('City'), 'Lisb');

		view.rerender(page([pace], [city]));

		await waitFor(() => expect(runtimes.at(-1)!.container.getFocusedPath()).toBeUndefined());
		expect(runtimes.at(-1)!.container.getSnapshot().values).toMatchObject({ city: 'Lisb' });
	});

	test('ends with its field when the new config has no such field', async () => {
		visits.length = 0;
		dispatched.length = 0;
		const view = render(show([watched, pace]));
		await typeIn(field('City'), 'Lisb');

		view.rerender(show([pace]));
		await userEvent.click(field('Pace'));

		expect(visits).toEqual(['focus city']);
		await waitFor(() => expect(seen('field_focus').map((context) => context.field?.path)).toContain('pace'));
		expect(seen('field_commit')).toEqual([]);
	});
});
