import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@schema-engine/forms-react';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

/**
 * The smoke test of an installed registry: it runs inside a shadcn app, against the components the CLI copied and the
 * app's own `ui` components, and is copied there by `scripts/check-registry-install.ts`.
 *
 * @remarks
 * Every input `$type` the installed barrel registers is filled through its real control and submitted, and the
 * submission must equal the declared value. Unlike the repository's own browser tests, nothing here is a stand-in: a
 * popup is opened before its option is chosen, as in an app.
 */
const engine = createFormEngine({ elements: schemaFormRegistrations });

const stars = [
	{ value: 1, label: 'One star' },
	{ value: 2, label: 'Two stars' },
];

/** The first enabled day with this number that a calendar shows, as the control a user clicks (a button, or a cell with the button role). */
const day = (number: string) =>
	Array.from(document.querySelectorAll<HTMLElement>('[role="grid"] button, [role="grid"] [role="button"]')).find(
		(control) =>
			control.textContent === number &&
			!(control as HTMLButtonElement).disabled &&
			control.getAttribute('aria-disabled') !== 'true',
	)!;

/**
 * Clicks what a user clicks to toggle a control: its label when the control is a visually hidden input inside one, as
 * React Aria draws a checkbox, a radio and a switch, and the control itself otherwise.
 */
const press = (control: HTMLElement) => userEvent.click(control.closest('label') ?? control);

/**
 * Chooses an option of an open combobox list with a DOM click.
 *
 * @remarks
 * React Aria closes a combobox list on any scroll, and Playwright scrolls an option into view before it clicks, so a
 * pointer click never lands. The DOM click is the press every base's options handle.
 */
const pick = async (name: string) => (await screen.findByRole('option', { name })).click();

/** The control that opens a popup, a combobox or a button by base, found by the label of its field. */
const opener = (name: string) =>
	screen.queryByRole('combobox', { name }) ?? screen.getByRole('button', { name: new RegExp(name) });

interface Case {
	$type: string;
	name: string;
	element: Record<string, unknown>;
	drive: () => Promise<void>;
	submits: Record<string, unknown>;
}

const cases: Case[] = [
	{
		$type: 'input',
		name: 'input',
		element: { $type: 'input', id: 'text', name: 'text', label: 'Text' },
		drive: () => userEvent.fill(screen.getByRole('textbox', { name: 'Text' }), 'hello'),
		submits: { text: 'hello' },
	},
	{
		$type: 'textarea',
		name: 'textarea',
		element: { $type: 'textarea', id: 'notes', name: 'notes', label: 'Notes' },
		drive: () => userEvent.fill(screen.getByRole('textbox', { name: 'Notes' }), 'some notes'),
		submits: { notes: 'some notes' },
	},
	{
		$type: 'number',
		name: 'number',
		element: { $type: 'number', id: 'age', name: 'age', label: 'Age' },
		drive: () => userEvent.fill(screen.getByRole('textbox', { name: 'Age' }), '42'),
		submits: { age: 42 },
	},
	{
		$type: 'switch',
		name: 'switch',
		element: { $type: 'switch', id: 'on', name: 'on', label: 'On' },
		drive: () => press(screen.getByRole('switch', { name: 'On' })),
		submits: { on: true },
	},
	{
		$type: 'checkbox',
		name: 'checkbox',
		element: { $type: 'checkbox', id: 'agree', name: 'agree', label: 'Agree' },
		drive: () => press(screen.getByRole('checkbox', { name: 'Agree' })),
		submits: { agree: true },
	},
	{
		$type: 'masked-input',
		name: 'masked-input',
		element: { $type: 'masked-input', id: 'zip', name: 'zip', label: 'Zip', mask: '000-00' },
		drive: () => userEvent.type(screen.getByRole('textbox', { name: 'Zip' }), '12345'),
		submits: { zip: '123-45' },
	},
	{
		$type: 'input-otp',
		name: 'input-otp',
		element: { $type: 'input-otp', id: 'code', name: 'code', label: 'Code', length: 4 },
		drive: () => userEvent.type(screen.getByRole('textbox', { name: 'Code' }), '1234'),
		submits: { code: '1234' },
	},
	{
		$type: 'phone-input',
		name: 'phone-input',
		element: { $type: 'phone-input', id: 'phone', name: 'phone', label: 'Phone', defaultCountry: 'US' },
		drive: () => userEvent.type(screen.getByRole('textbox', { name: /Phone/ }), '4155550123'),
		submits: { phone: '+14155550123' },
	},
	{
		$type: 'date',
		name: 'date',
		element: { $type: 'date', id: 'start', name: 'start', label: 'Start' },
		drive: async () => {
			await userEvent.click(screen.getByRole('button', { name: 'Start' }));
			await userEvent.click(day('15'));
		},
		submits: { start: expect.stringMatching(/^\d{4}-\d{2}-15$/) },
	},
	{
		$type: 'date-range',
		name: 'date-range',
		element: { $type: 'date-range', id: 'trip', name: 'trip', label: 'Trip' },
		drive: async () => {
			await userEvent.click(screen.getByRole('button', { name: 'Trip' }));
			await userEvent.click(day('10'));
			await userEvent.click(day('12'));
			await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
		},
		submits: { trip: { from: expect.stringMatching(/-10$/), to: expect.stringMatching(/-12$/) } },
	},
	{
		$type: 'drop-zone',
		name: 'drop-zone',
		element: { $type: 'drop-zone', id: 'upload', name: 'upload', label: 'Upload' },
		drive: () =>
			userEvent.upload(
				document.querySelector<HTMLInputElement>('input[type="file"]')!,
				new File(['hello'], 'hello.txt', { type: 'text/plain' }),
			),
		submits: { upload: [expect.objectContaining({ name: 'hello.txt' })] },
	},
	{
		$type: 'select',
		name: 'select',
		element: { $type: 'select', id: 'rating', name: 'rating', label: 'Rating', options: stars },
		drive: async () => {
			await userEvent.click(opener('Rating'));
			await userEvent.click(await screen.findByRole('option', { name: 'Two stars' }));
		},
		submits: { rating: 2 },
	},
	{
		$type: 'select',
		name: 'select with multiple',
		element: { $type: 'select', id: 'tags', name: 'tags', label: 'Tags', multiple: true, options: stars },
		drive: async () => {
			await userEvent.click(opener('Tags'));
			await userEvent.click(await screen.findByRole('option', { name: 'Two stars' }));
			await userEvent.click(await screen.findByRole('option', { name: 'One star' }));
			await userEvent.keyboard('{Escape}');
		},
		submits: { tags: [2, 1] },
	},
	{
		$type: 'combobox',
		name: 'combobox',
		element: { $type: 'combobox', id: 'flavour', name: 'flavour', label: 'Flavour', options: stars },
		drive: async () => {
			await userEvent.click(opener('Flavour'));
			await userEvent.keyboard('{ArrowDown}');
			await pick('Two stars');
		},
		submits: { flavour: 2 },
	},
	{
		$type: 'combobox',
		name: 'combobox with multiple',
		element: {
			$type: 'combobox',
			id: 'flavours',
			name: 'flavours',
			label: 'Flavours',
			multiple: true,
			options: stars,
		},
		drive: async () => {
			await userEvent.click(opener('Flavours'));
			await userEvent.keyboard('{ArrowDown}');
			await pick('One star');
			await pick('Two stars');
			await userEvent.keyboard('{Escape}');
		},
		submits: { flavours: [1, 2] },
	},
	{
		$type: 'radio',
		name: 'radio',
		element: { $type: 'radio', id: 'service', name: 'service', label: 'Service', options: stars },
		drive: () => press(screen.getByRole('radio', { name: 'Two stars' })),
		submits: { service: 2 },
	},
	{
		$type: 'checkbox-group',
		name: 'checkbox-group',
		element: { $type: 'checkbox-group', id: 'extras', name: 'extras', label: 'Extras', options: stars },
		drive: async () => {
			await press(screen.getByRole('checkbox', { name: 'Two stars' }));
			await press(screen.getByRole('checkbox', { name: 'One star' }));
		},
		submits: { extras: [2, 1] },
	},
	{
		$type: 'slider',
		name: 'slider',
		element: { $type: 'slider', id: 'volume', name: 'volume', label: 'Volume', min: 0, max: 10, defaultValue: 5 },
		drive: async () => {
			(await screen.findByRole('slider')).focus();
			await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		},
		submits: { volume: 7 },
	},
];

/** Registrations that hold no value of their own: a submit button, an alert and the containers. */
const valueless = (registration: object) => !('value' in registration);

describe('the installed registry', () => {
	test('has a case for every input it registers', () => {
		const registered = schemaFormRegistrations.filter((r) => !valueless(r)).map((r) => r.$type);
		expect(registered.filter((type) => !cases.some((c) => c.$type === type))).toEqual([]);
	});
});

describe.each(cases)('$name', ({ element, drive, submits }) => {
	test('drives its control, submits, and holds the type its declaration says', async () => {
		const onSubmit = vi.fn();
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const config = engine.validateForm({
			id: 'values',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [element, { $type: 'submit', id: 'send', name: 'send', label: 'Send' }],
				},
			],
		});
		render(<FormRenderer engine={engine} config={config} onSubmit={onSubmit} />);

		await drive();
		await userEvent.click(await screen.findByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length + error.mock.calls.length).toBeGreaterThan(0);
		expect(error.mock.calls).toEqual([]);
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual(submits);
	});
});
