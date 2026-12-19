import { createRoot } from '@ecopages/jsx/client';
import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { FormMessages } from '@/components';
import { FormRenderer, type FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { germanMessages, messagesSsrConfig } from '../ssr/messages-fixture';
import { requiredGroup } from '../ssr/required-group';
import { containerOf, fieldOf } from './mount-field';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

async function mountForm(messages?: FormMessages) {
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(FormRenderer({ config: engine.validateForm(messagesSsrConfig), engine, messages }));
	await expect.poll(() => host.querySelector('[data-rui-managed-list]')).toBeTruthy();
	return {
		host,
		renderer: host.querySelector<FormRendererElement>('se-form-renderer')!,
		chipListNames: () =>
			[...host.querySelectorAll('[data-rui-managed-list]')].map((list) => list.getAttribute('aria-label')),
		labelOf: (selector: string) => host.querySelector(selector)!.getAttribute('aria-label'),
		listboxNames: () =>
			['se-select', 'se-combobox'].map((tag) =>
				host.querySelector(`${tag} [role="listbox"]`)!.getAttribute('aria-label'),
			),
		removeNames: () =>
			[...host.querySelectorAll('[data-rui-managed-list] [data-tag-remove]')].map((button) =>
				button.getAttribute('aria-label'),
			),
		stepperNames: () =>
			[...host.querySelectorAll('se-field [data-number-field-action="increment"]')].map((button) =>
				button.getAttribute('aria-label'),
			),
		textOf: (selector: string) => host.querySelector(selector)!.textContent,
	};
}

const germanListboxes = [germanMessages.options, germanMessages.suggestions];
const germanRemoveButtons = ['Sales entfernen', 'News entfernen'];

test('a client render names the parts with the messages of its renderer', async () => {
	const { chipListNames, labelOf, listboxNames, removeNames } = await mountForm(germanMessages);
	await expect.poll(() => listboxNames()).toEqual(germanListboxes);
	await expect.poll(() => removeNames()).toEqual(germanRemoveButtons);
	await expect.element(page.getByRole('combobox', { name: 'Topics' })).toBeInTheDocument();
	await expect.element(page.getByRole('combobox', { name: 'Teams' })).toBeInTheDocument();

	await expect.poll(() => chipListNames()).toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	expect(labelOf('se-select [data-select-toggle]')).toBe(germanMessages.showOptions);
	await expect.element(page.getByRole('textbox', { name: 'Zeichen 2 von 4' })).toBeInTheDocument();
});

test('a missing message leaves the default', async () => {
	const { chipListNames, labelOf, listboxNames, removeNames } = await mountForm({
		showOptions: germanMessages.showOptions,
	});
	await expect.poll(() => listboxNames()).toEqual(['Options', 'Suggestions']);
	await expect.poll(() => removeNames()).toEqual(['Remove Sales', 'Remove News']);

	await expect.poll(() => chipListNames()).toEqual(['Tags', 'Tags']);
	expect(labelOf('se-select [data-select-toggle]')).toBe(germanMessages.showOptions);
	expect(labelOf('se-select [data-select-clear]')).toBe('Clear selection');
	expect(labelOf('se-combobox [data-combobox-trigger]')).toBe('Show suggestions');
	expect(labelOf('se-input-otp input')).toBe('Character 1 of 4');
});

test('messages assigned later reach the parts, and removing them restores the defaults', async () => {
	const { renderer, chipListNames, labelOf, listboxNames, removeNames } = await mountForm();
	await expect.poll(() => labelOf('se-input-otp input')).toBe('Character 1 of 4');

	renderer.messages = germanMessages;
	await expect.poll(() => listboxNames()).toEqual(germanListboxes);
	await expect.poll(() => removeNames()).toEqual(germanRemoveButtons);

	await expect.poll(() => chipListNames()).toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	await expect.poll(() => labelOf('se-select [data-select-clear]')).toBe(germanMessages.clearSelection);
	await expect.poll(() => labelOf('se-input-otp input')).toBe('Zeichen 1 von 4');

	renderer.messages = {};

	await expect.poll(() => listboxNames()).toEqual(['Options', 'Suggestions']);
	await expect.poll(() => removeNames()).toEqual(['Remove Sales', 'Remove News']);
	await expect.poll(() => labelOf('se-select [data-select-clear]')).toBe('Clear selection');
	await expect.poll(() => labelOf('se-input-otp input')).toBe('Character 1 of 4');
});

test('a client render names the steppers and words the combobox and drop zone, in rows added later too', async () => {
	const { host, stepperNames, textOf } = await mountForm(germanMessages);

	await expect.poll(() => stepperNames()).toEqual([germanMessages.increment, germanMessages.increment]);
	expect(textOf('se-combobox')).toContain(germanMessages.noResults);
	expect(textOf('se-drop-zone')).toContain(germanMessages.dropZoneTitle);
	expect(textOf('se-drop-zone')).toContain(germanMessages.dropZoneUpload);

	await userEvent.click(host.querySelector<HTMLElement>('.se-form-array__add')!);

	await expect.poll(() => stepperNames()).toEqual(Array(3).fill(germanMessages.increment));
});

test('a drop zone that holds a file words how to replace it', async () => {
	const { host, textOf } = await mountForm(germanMessages);

	await userEvent.upload(
		host.querySelector<HTMLInputElement>('se-drop-zone input')!,
		new File(['a'], 'photo.png', { type: 'image/png' }),
	);

	await expect.poll(() => textOf('se-drop-zone')).toContain(germanMessages.dropZoneReplace);
});

test('new messages reach the steppers, the combobox and the drop zone, and removing them restores the defaults', async () => {
	const { renderer, stepperNames, textOf } = await mountForm();
	await expect.poll(() => stepperNames()).toEqual(['Increment', 'Increment']);

	renderer.messages = germanMessages;

	await expect.poll(() => stepperNames()).toEqual([germanMessages.increment, germanMessages.increment]);
	await expect.poll(() => textOf('se-combobox')).toContain(germanMessages.noResults);
	await expect.poll(() => textOf('se-drop-zone')).toContain(germanMessages.dropZoneTitle);

	renderer.messages = {};

	await expect.poll(() => stepperNames()).toEqual(['Increment', 'Increment']);
	await expect.poll(() => textOf('se-combobox')).toContain('No results found.');
	await expect.poll(() => textOf('se-drop-zone')).toContain('Upload a file');
});

test('a number keeps what the user typed, and what a constraint wrote, when the messages change', async () => {
	const { host, renderer, stepperNames } = await mountForm();
	const input = () => fieldOf(host, 'seats').querySelector<HTMLInputElement>('input')!;
	const typed = input();
	await userEvent.fill(typed, '7');
	await expect.poll(() => containerOf(host.querySelector('rui-form')!).getSnapshot().values.seats).toBe(7);
	containerOf(host.querySelector('rui-form')!).setValue('code', '0000');
	await expect.poll(() => typed.disabled).toBe(true);

	renderer.messages = germanMessages;
	await expect.poll(() => stepperNames()[0]).toBe(germanMessages.increment);

	expect(input()).toBe(typed);
	expect(typed.value).toBe('7');
	expect(typed.disabled).toBe(true);
});

test('a drop zone words the files past those it names', async () => {
	const { host } = await mountForm(germanMessages);
	const proofs = () => fieldOf(host, 'proofs');

	await userEvent.upload(
		proofs().querySelector<HTMLInputElement>('input')!,
		['a', 'b', 'c', 'd'].map((name) => new File(['x'.repeat(2000)], `${name}$&.png`, { type: 'image/png' })),
	);

	await expect.poll(() => proofs().textContent).toContain('a$&.png, b$&.png und c$&.png und 1 weitere');
});

const channels = () => page.getByRole('group', { name: 'Channels *' });
const terms = () => page.getByRole('group').last();

test('a required group is described in the words of its renderer, which messages assigned later replace', async () => {
	const { renderer } = await mountForm(germanMessages);
	await expect.element(channels()).toHaveAccessibleDescription(germanMessages.required);

	renderer.messages = { required: 'Obligatoire' };
	await expect.element(channels()).toHaveAccessibleDescription('Obligatoire');

	renderer.messages = {};
	await expect.element(channels()).toHaveAccessibleDescription('Required');

	renderer.messages = germanMessages;
	await expect.element(channels()).toHaveAccessibleDescription(germanMessages.required);
});

test('a requiredText passed to FormField wins over the messages, which apply again without it', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({ id: 'own-text', steps: [{ id: 'main', title: 'Main', elements: [] }] });
	const root = createRoot(host);
	const render = (requiredText?: string) =>
		root.render(FormRenderer({ config, engine, messages: germanMessages, children: requiredGroup(requiredText) }));
	render('Pflicht');
	await expect.element(terms()).toHaveAccessibleDescription('Pflicht');
	const renderer = host.querySelector<FormRendererElement>('se-form-renderer')!;

	renderer.messages = { required: 'Obligatoire' };
	await renderer.updateComplete;
	await expect.element(terms()).toHaveAccessibleDescription('Pflicht');

	render();
	await expect.element(terms()).toHaveAccessibleDescription(germanMessages.required);
});

test.each([
	['Pflicht', 'Pflicht'],
	[undefined, 'Required'],
])('outside a renderer a field with requiredText %s is described as %s', async (requiredText, said) => {
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(requiredGroup(requiredText));

	await expect.element(terms()).toHaveAccessibleDescription(said);
});
