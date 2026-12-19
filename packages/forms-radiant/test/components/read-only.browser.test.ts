import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import '@/styles/appearance.css';
import '@/styles/hosts.css';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRoot } from '@ecopages/jsx/client';
import { jsx } from '@ecopages/jsx';
import { RuiSelect, RuiSelectListbox } from '@ecopages/radiant-ui/select';
import { FormField } from '@/elements/form-field';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

test.each([
	['input', {}],
	['textarea', {}],
	['number', {}],
	['masked-input', { mask: '0000' }],
])('a read-only %s takes no typing', async ($type, extra) => {
	const { host, field } = await mountField({ $type, id: 'f', name: 'f', label: 'F', readOnly: true, ...extra });
	const control = host.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not([type="hidden"]), textarea')!;

	await expect.poll(() => control.readOnly).toBe(true);
	await userEvent.type(control, '12');

	expect(control.value).toBe('');
	expect(containerOf(field).getValue('f') ?? '').toBe('');
});

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

const plans = [
	{ value: 'basic', label: 'Basic' },
	{ value: 'pro', label: 'Pro' },
];

const within = (host: HTMLElement, selector: string) => host.querySelector<HTMLElement>(selector)!;
const option = (host: HTMLElement, value: string) => within(host, `[role="option"][data-value="${value}"]`);
const label = (host: HTMLElement, value: string) => within(host, `label:has(input[value="${value}"])`);

/**
 * A read-only element, where it says it is read-only, the part that takes focus, and what a user does to change it.
 *
 * @remarks Every case starts from `start` and must submit it unchanged.
 */
interface Case {
	name: string;
	element: Record<string, unknown>;
	start: unknown;
	readOnly: (host: HTMLElement) => HTMLElement;
	focusable: (host: HTMLElement) => HTMLElement;
	tamper: (host: HTMLElement) => Promise<void>;
}

const cases: Case[] = [
	{
		name: 'select',
		element: { $type: 'select', options: plans },
		start: 'basic',
		readOnly: (host) => within(host, '[data-select-trigger]'),
		focusable: (host) => within(host, '[data-select-trigger]'),
		tamper: async (host) => {
			await userEvent.click(within(host, '[data-select-trigger]'));
			await userEvent.click(option(host, 'pro'));
		},
	},
	{
		name: 'select with multiple',
		element: { $type: 'select', multiple: true, options: plans },
		start: ['basic'],
		readOnly: (host) => within(host, '[data-select-trigger]'),
		focusable: (host) => within(host, '[data-select-trigger]'),
		tamper: async (host) => {
			await userEvent.click(within(host, '[data-select-trigger]'));
			await userEvent.click(option(host, 'pro'));
			await userEvent.click(option(host, 'basic'));
		},
	},
	{
		name: 'combobox',
		element: { $type: 'combobox', options: plans },
		start: 'basic',
		readOnly: (host) => within(host, '[data-combobox-input]'),
		focusable: (host) => within(host, '[data-combobox-input]'),
		tamper: async (host) => {
			await userEvent.click(within(host, '[data-combobox-input]'));
			await userEvent.keyboard('{End}{Backspace>5/}Pro');
			option(host, 'pro').click();
		},
	},
	{
		name: 'radio',
		element: { $type: 'radio', options: plans },
		start: 'basic',
		readOnly: (host) => within(host, '[role="radiogroup"]'),
		focusable: (host) => within(host, 'input[value="basic"]'),
		tamper: async (host) => {
			await userEvent.click(label(host, 'pro'));
			within(host, 'input[value="basic"]').focus();
			await userEvent.keyboard('{ArrowDown}');
		},
	},
	{
		name: 'checkbox',
		element: { $type: 'checkbox' },
		start: true,
		readOnly: (host) => within(host, 'input[type="checkbox"]'),
		focusable: (host) => within(host, 'input[type="checkbox"]'),
		tamper: async (host) => {
			within(host, 'input[type="checkbox"]').focus();
			await userEvent.keyboard(' ');
		},
	},
	{
		name: 'switch',
		element: { $type: 'switch' },
		start: true,
		readOnly: (host) => within(host, '[role="switch"]'),
		focusable: (host) => within(host, '[role="switch"]'),
		tamper: async (host) => {
			await userEvent.click(within(host, 'label:has([role="switch"]), label'));
		},
	},
	{
		name: 'checkbox-group',
		element: { $type: 'checkbox-group', options: plans },
		start: ['basic'],
		readOnly: (host) => within(host, 'input[value="pro"]'),
		focusable: (host) => within(host, 'input[value="pro"]'),
		tamper: async (host) => {
			await userEvent.click(label(host, 'pro'));
			await userEvent.click(label(host, 'basic'));
		},
	},
	{
		name: 'slider',
		element: { $type: 'slider', min: 0, max: 10 },
		start: 4,
		readOnly: (host) => within(host, '[role="slider"]'),
		focusable: (host) => within(host, '[role="slider"]'),
		tamper: async (host) => {
			within(host, '[role="slider"]').focus();
			await userEvent.keyboard('{ArrowRight}{ArrowRight}{End}');
		},
	},
];

describe.each(cases)('a read-only $name', ({ element, start, readOnly, focusable, tamper }) => {
	test('keeps its value when the user tries to change it, says so, stays focusable and submits the value', async () => {
		const onSubmit = vi.fn();
		const config = engine.validateForm({
			id: 'read-only',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ id: 'field', name: 'field', label: 'Field', readOnly: true, defaultValue: start, ...element },
					],
				},
			],
		});
		const host = document.createElement('div');
		document.body.append(host);
		createRoot(host).render(FormRenderer({ config, engine, onSubmit }));
		await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
		const field = host.querySelector<HTMLElement>('se-field')!;
		await expect.poll(() => containerOf(field)).toBeTruthy();

		await expect.poll(() => readOnly(host)?.getAttribute('aria-readonly')).toBe('true');
		focusable(host).focus();
		expect(focusable(host)).toHaveFocus();
		expect(focusable(host)).not.toBeDisabled();

		await tamper(host);

		expect(containerOf(field).getValue('field')).toEqual(start);
		host.querySelector('form')!.requestSubmit();
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ field: start });
	});
});

test('a read-only drop zone opens no file chooser and keeps no file a user drops', async () => {
	const { host, field } = await mountField({
		$type: 'drop-zone',
		id: 'upload',
		name: 'upload',
		label: 'Upload',
		readOnly: true,
	});
	const input = within(host, 'se-drop-zone input[type="file"]') as HTMLInputElement;
	const chooser = vi.fn();
	input.addEventListener('click', (event) => chooser(event.defaultPrevented));

	await userEvent.click(within(host, '.se-dropzone'));
	const transfer = new DataTransfer();
	transfer.items.add(new File(['hello'], 'hello.txt', { type: 'text/plain' }));
	within(host, '.se-dropzone').dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));

	expect(chooser).toHaveBeenCalledWith(true);
	await expect.poll(() => input.files?.length ?? 0).toBe(0);
	expect(containerOf(field).getValue('upload') ?? []).toEqual([]);
});

test.each([
	[
		'search of a select, marked as Radiant UI finds it and styled by the app',
		() =>
			jsx(RuiSelect, {
				children: jsx(RuiSelectListbox, { children: jsx('input', { 'data-autocomplete-input': true }) }),
			}),
		'[data-autocomplete-input]',
	],
	[
		'segment a server printed for a date input whose script has not loaded',
		() => jsx('rui-date-input', { children: jsx('span', { 'data-date-segment': true, contentEditable: 'true' }) }),
		'[data-date-segment]',
	],
])('a read-only field takes no typing into the %s', async (_part, control, selector) => {
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(jsx(FormField, { readOnly: true, children: control() }));
	await expect.poll(() => host.querySelector(selector)).toBeTruthy();

	const typing = new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: '1' });
	within(host, selector).dispatchEvent(typing);

	expect(typing.defaultPrevented).toBe(true);
});

test('a field that stops being read-only drops its aria-readonly and takes changes', async () => {
	const { host, field } = await mountField({
		$type: 'checkbox',
		id: 'agree',
		name: 'agree',
		label: 'Agree',
		readOnly: true,
	});
	const box = within(host, 'input[type="checkbox"]');
	await expect.poll(() => box.getAttribute('aria-readonly')).toBe('true');

	field.removeAttribute('data-se-read-only');

	await expect.poll(() => box.getAttribute('aria-readonly')).toBeNull();
	box.focus();
	await userEvent.keyboard(' ');
	expect(containerOf(field).getValue('agree')).toBe(true);
});
