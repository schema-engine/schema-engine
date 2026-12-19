import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { germanMessages } from './messages-fixture';

function mountServerMarkup(html = inject('ssrMessagesHtml')) {
	const app = document.createElement('div');
	app.innerHTML = html;
	expect(customElements.get('se-form-renderer')).toBe(FormRendererElement);
	document.body.append(app);
	onTestFinished(() => app.remove());
	return { app, renderer: app.querySelector<FormRendererElement>('se-form-renderer')! };
}

const requiredWords = (app: HTMLElement) =>
	[...app.querySelectorAll('[data-rui-required-description]')].map((text) => text.textContent);

const chipListNames = (app: HTMLElement) =>
	[...app.querySelectorAll('[data-rui-managed-list]')].map((list) => list.getAttribute('aria-label'));

const labelOf = (app: HTMLElement, selector: string) => app.querySelector(selector)!.getAttribute('aria-label');

/** The names the chip lists take from their views, which the control reads when it paints a list. */
const chipGroupLabels = (app: HTMLElement) =>
	[...app.querySelectorAll('[data-tag-group]')].map((group) => group.getAttribute('data-label'));

function expectGermanNames(app: HTMLElement) {
	expect(requiredWords(app)).toEqual([germanMessages.required]);
	expect(chipGroupLabels(app)).toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	expect(labelOf(app, 'se-select [data-select-clear]')).toBe(germanMessages.clearSelection);
	expect(labelOf(app, 'se-select [data-select-toggle]')).toBe(germanMessages.showOptions);
	expect(labelOf(app, 'se-combobox [data-combobox-clear]')).toBe(germanMessages.clearSelection);
	expect(labelOf(app, 'se-combobox [data-combobox-trigger]')).toBe(germanMessages.showSuggestions);
	expect(labelOf(app, 'se-input-otp input')).toBe('Zeichen 1 von 4');
	expect(labelOf(app, 'se-select [role="listbox"]')).toBe(germanMessages.options);
	expect(labelOf(app, 'se-combobox [role="listbox"]')).toBe(germanMessages.suggestions);
	expect(removeNames(app)).toEqual(['Sales entfernen', 'News entfernen']);
	expect(stepperNames(app, 'increment')).toEqual([germanMessages.increment, germanMessages.increment]);
	expect(stepperNames(app, 'decrement')).toEqual([germanMessages.decrement, germanMessages.decrement]);
	expect(app.querySelector('se-combobox')!.textContent).toContain(germanMessages.noResults);
	expect(dropZoneText(app)).toEqual([
		expect.stringContaining(`${germanMessages.dropZoneTitle}${germanMessages.dropZoneUpload}`),
		expect.stringContaining(`${germanMessages.dropZoneTitleMultiple}${germanMessages.dropZoneUpload}`),
		expect.stringContaining('mindestens 1,50 kB.'),
	]);
}

/** The names of the remove buttons of the chips the controls painted. */
const removeNames = (app: HTMLElement) =>
	[...app.querySelectorAll('[data-rui-managed-list] [data-tag-remove]')].map((button) =>
		button.getAttribute('aria-label'),
	);

const stepperNames = (app: HTMLElement, action: 'increment' | 'decrement') =>
	[...app.querySelectorAll(`[data-number-field-action="${action}"]`)].map((button) =>
		button.getAttribute('aria-label'),
	);

const dropZoneText = (app: HTMLElement) => [...app.querySelectorAll('se-drop-zone')].map((host) => host.textContent);

/** Lets the hosts upgrade and register their controls with the form's own store. */
const hydrated = () => new Promise((resolve) => setTimeout(resolve, 300));

test('server markup hydrates with its messages when the app assigns only the engine', async () => {
	const { app, renderer } = mountServerMarkup();
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();

	await expect
		.poll(() => chipListNames(app))
		.toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	expectGermanNames(app);
	expect(renderer.messages).toEqual(germanMessages);
});

test('messages changed after hydration replace those the server rendered', async () => {
	const { app, renderer } = mountServerMarkup();
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => removeNames(app)).toEqual(['Sales entfernen', 'News entfernen']);

	renderer.messages = { removeOption: 'Retirer {label}', options: 'Choix', required: 'Obligatoire' };

	await expect.poll(() => removeNames(app)).toEqual(['Retirer Sales', 'Retirer News']);
	expect(labelOf(app, 'se-select [role="listbox"]')).toBe('Choix');
	expect(labelOf(app, 'se-combobox [role="listbox"]')).toBe('Suggestions');
	await expect.poll(() => requiredWords(app)).toEqual(['Obligatoire']);

	renderer.messages = {};

	await expect.poll(() => requiredWords(app)).toEqual(['Required']);
});

test('the required text the server printed is never replaced while the markup hydrates', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrMessagesHtml');
	const said = new Set(requiredWords(app));
	const observer = new MutationObserver(() => requiredWords(app).forEach((word) => said.add(word)));
	observer.observe(app, { subtree: true, childList: true, characterData: true });
	onTestFinished(() => {
		observer.disconnect();
		app.remove();
	});
	document.body.append(app);

	await hydrated();
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	await hydrated();

	expect([...said]).toEqual([germanMessages.required]);
});

test('a requiredText the server printed stays through hydration and new messages', async () => {
	const { app, renderer } = mountServerMarkup(inject('ssrRequiredTextHtml'));
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await hydrated();
	expect(requiredWords(app)).toEqual(['Pflicht']);

	renderer.messages = { required: 'Obligatoire' };
	await renderer.updateComplete;
	await hydrated();

	expect(requiredWords(app)).toEqual(['Pflicht']);
});

test('the number input the server printed is the one the hydrated host keeps', async () => {
	const { app, renderer } = mountServerMarkup();
	const printed = [...app.querySelectorAll('se-number input')];
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();

	await expect.poll(() => customElements.get('se-number')).toBeDefined();
	expect([...app.querySelectorAll('se-number input')]).toEqual(printed);
	expect(printed).toHaveLength(2);
});

test('a number typed into the server markup before it hydrates is the value of the form', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrMessagesHtml');
	app.querySelector<HTMLInputElement>('se-number input')!.value = '9';
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();

	await expect.poll(() => form.container!.getSnapshot().values.seats).toBe(9);
	expect(app.querySelector<HTMLInputElement>('se-number input')!.value).toBe('9');
});

test('a number typed before the hosts upgrade is kept while the app has not assigned the engine', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrMessagesHtml');
	app.querySelector<HTMLInputElement>('se-number input')!.value = '9';
	document.body.append(app);
	onTestFinished(() => app.remove());

	await hydrated();
	expect(app.querySelector<HTMLInputElement>('se-number input')!.value).toBe('9');
});

test('server markup keeps its names while the app has not assigned the engine', async () => {
	const { app } = mountServerMarkup();

	await hydrated();
	expectGermanNames(app);
});
