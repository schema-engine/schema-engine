import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

/** One element of the fixture: the nodes of its control, how they show a value, and how a visitor changes it. */
interface Control {
	readonly name: string;
	/** The selector of the nodes the server renders for the control, which hydration keeps. */
	readonly nodes: string;
	readonly shown: (app: ParentNode) => unknown;
	readonly start: { readonly value: unknown; readonly shown: unknown };
	readonly change: (app: HTMLElement) => Promise<void>;
	readonly changed: unknown;
	readonly written: { readonly value: unknown; readonly shown: unknown };
}

const one = (app: ParentNode, selector: string) => app.querySelector<HTMLElement>(selector)!;

const input = (app: ParentNode, selector: string) => app.querySelector<HTMLInputElement>(selector)!;

const checkedValues = (app: ParentNode, host: string) =>
	[...app.querySelectorAll<HTMLInputElement>(`${host} input:checked`)].map((checked) => checked.value);

const option = (app: ParentNode, host: string) => one(app, `${host} [role="option"][data-value="b"]`);

const text = (selector: string): Omit<Control, 'name' | 'start' | 'changed' | 'written'> => ({
	nodes: selector,
	shown: (app) => input(app, selector).value,
	change: (app) => userEvent.fill(one(app, selector), 'Typed'),
});

const toggle = (selector: string): Omit<Control, 'name' | 'start' | 'changed' | 'written'> => ({
	nodes: selector,
	shown: (app) => input(app, selector).checked,
	change: (app) => userEvent.click(one(app, selector)),
});

const controls: readonly Control[] = [
	{
		name: 'input',
		...text('input[name="input"]'),
		start: { value: 'Ada', shown: 'Ada' },
		changed: 'Typed',
		written: { value: 'Grace', shown: 'Grace' },
	},
	{
		name: 'textarea',
		...text('textarea[name="textarea"]'),
		start: { value: 'Note', shown: 'Note' },
		changed: 'Typed',
		written: { value: 'Other', shown: 'Other' },
	},
	{
		name: 'number',
		nodes: 'rui-number-field input[data-number-field-input]',
		shown: (app) => input(app, 'rui-number-field input[data-number-field-input]').value,
		start: { value: 3, shown: '3' },
		change: async (app) => {
			await userEvent.fill(one(app, 'rui-number-field input[data-number-field-input]'), '7');
			await userEvent.tab();
		},
		changed: 7,
		written: { value: 9, shown: '9' },
	},
	{
		name: 'slider',
		nodes: 'se-slider [role="slider"]',
		shown: (app) => one(app, 'se-slider [role="slider"]').getAttribute('aria-valuenow'),
		start: { value: 4, shown: '4' },
		change: async (app) => {
			one(app, 'se-slider [role="slider"]').focus();
			await userEvent.keyboard('{ArrowRight}');
		},
		changed: 5,
		written: { value: 8, shown: '8' },
	},
	{
		name: 'checkbox',
		...toggle('input[type="checkbox"][name="checkbox"]'),
		start: { value: true, shown: true },
		changed: false,
		written: { value: true, shown: true },
	},
	{
		name: 'switch',
		...toggle('input[role="switch"][name="switch"]'),
		start: { value: true, shown: true },
		changed: false,
		written: { value: true, shown: true },
	},
	{
		name: 'group',
		nodes: 'se-checkbox-group input',
		shown: (app) => checkedValues(app, 'se-checkbox-group'),
		start: { value: ['a'], shown: ['a'] },
		change: (app) => userEvent.click(one(app, 'se-checkbox-group input[value="b"]')),
		changed: ['a', 'b'],
		written: { value: ['b'], shown: ['b'] },
	},
	{
		name: 'radio',
		nodes: 'se-radio-group input',
		shown: (app) => checkedValues(app, 'se-radio-group'),
		start: { value: 'a', shown: ['a'] },
		change: (app) => userEvent.click(one(app, 'se-radio-group input[value="b"]')),
		changed: 'b',
		written: { value: 'a', shown: ['a'] },
	},
	{
		name: 'select',
		nodes: 'se-select [data-select-trigger], se-select [data-select-value], se-select [role="option"]',
		shown: (app) => one(app, 'se-select [data-select-value]').textContent,
		start: { value: 'a', shown: 'Apples' },
		change: async (app) => {
			await userEvent.click(one(app, 'se-select [data-select-trigger]'));
			await userEvent.click(option(app, 'se-select'));
		},
		changed: 'b',
		written: { value: 'a', shown: 'Apples' },
	},
	{
		name: 'combobox',
		nodes: 'se-combobox [data-combobox-input], se-combobox [data-combobox-trigger], se-combobox [role="option"]',
		shown: (app) => input(app, 'se-combobox [data-combobox-input]').value,
		start: { value: 'a', shown: 'Apples' },
		change: async (app) => {
			await userEvent.fill(one(app, 'se-combobox [data-combobox-input]'), 'Ban');
			await userEvent.click(option(app, 'se-combobox'));
		},
		changed: 'b',
		written: { value: 'a', shown: 'Apples' },
	},
];

test.each(controls)(
	'a server-rendered $name field hydrates the control it served, which reads a change and takes a value from code',
	async (control) => {
		const served = document.createElement('template');
		served.innerHTML = inject('ssrControlValuesHtml');
		const nodesOf = (root: ParentNode) => [...root.querySelectorAll(control.nodes)];
		const nodes = nodesOf(served.content);
		expect(nodes).not.toHaveLength(0);
		expect(control.shown(served.content)).toEqual(control.start.shown);
		const expectServedNodes = (app: ParentNode) => {
			const current = nodesOf(app);
			expect(current).toHaveLength(nodes.length);
			expect(current.filter((node, index) => node !== nodes[index])).toEqual([]);
		};

		const app = document.createElement('div');
		app.append(served.content);
		const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
		renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
		document.body.append(app);
		onTestFinished(() => app.remove());
		const form = app.querySelector('rui-form')!;
		await expect.poll(() => new FormController(form).container).toBeTruthy();
		const container = containerOf(form);
		const value = () => container.getValue(control.name);

		await expect.poll(value).toEqual(control.start.value);
		await expect.poll(() => control.shown(app)).toEqual(control.start.shown);
		expectServedNodes(app);

		await control.change(app);
		await expect.poll(value).toEqual(control.changed);

		container.setValue(control.name, control.written.value);
		await expect.poll(() => control.shown(app)).toEqual(control.written.shown);
		expectServedNodes(app);
	},
);

const clickWhen = async (app: ParentNode, selector: string, checked: boolean) => {
	if (input(app, selector).checked !== checked) await userEvent.click(one(app, selector));
};

/**
 * What a user makes of each control while the form has no engine, whatever hydration left in it: a change that ends on
 * a value other than the default.
 */
const earlyChanges: readonly { name: string; change: (app: HTMLElement) => Promise<void>; value: unknown }[] = [
	{ name: 'input', change: (app) => userEvent.fill(one(app, 'input[name="input"]'), 'Typed'), value: 'Typed' },
	{
		name: 'textarea',
		change: (app) => userEvent.fill(one(app, 'textarea[name="textarea"]'), 'Typed'),
		value: 'Typed',
	},
	{
		name: 'number',
		change: async (app) => {
			await userEvent.fill(one(app, 'rui-number-field input[data-number-field-input]'), '7');
			await userEvent.tab();
		},
		value: 7,
	},
	{
		name: 'slider',
		change: async (app) => {
			one(app, 'se-slider [role="slider"]').focus();
			await userEvent.keyboard('{Home}{ArrowRight}');
		},
		value: 1,
	},
	...['checkbox', 'switch'].map((name) => ({
		name,
		change: async (app: HTMLElement) => {
			const selector = `input[type="checkbox"][name="${name}"]`;
			await clickWhen(app, selector, true);
			await clickWhen(app, selector, false);
		},
		value: false,
	})),
	{
		name: 'group',
		change: async (app) => {
			await clickWhen(app, 'se-checkbox-group input[value="b"]', true);
			await clickWhen(app, 'se-checkbox-group input[value="a"]', false);
		},
		value: ['b'],
	},
	{ name: 'radio', change: (app) => userEvent.click(one(app, 'se-radio-group input[value="b"]')), value: 'b' },
	{
		name: 'select',
		change: async (app) => {
			one(app, 'se-select [data-select-trigger]').focus();
			await userEvent.keyboard('{Enter}');
			await hydrated();
			await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
		},
		value: 'b',
	},
	{
		name: 'combobox',
		change: async (app) => {
			await userEvent.fill(one(app, 'se-combobox [data-combobox-input]'), 'Ban');
			await userEvent.click(option(app, 'se-combobox'));
		},
		value: 'b',
	},
];

function mountServedControls() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrControlValuesHtml');
	return {
		app,
		connect: () => {
			document.body.append(app);
			onTestFinished(() => app.remove());
		},
		assignEngine: async () => {
			app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
				elements: schemaFormRegistrations,
			});
			const form = app.querySelector('rui-form')!;
			await expect.poll(() => new FormController(form).container).toBeTruthy();
			return containerOf(form);
		},
	};
}

/** Lets the hosts register their controls with the form's own store, which it has until an engine arrives. */
const hydrated = () => new Promise((resolve) => setTimeout(resolve, 300));

test.each(earlyChanges)(
	'what the user made of a server-rendered $name field stays when the app assigns the engine',
	async ({ name, change, value }) => {
		const { app, connect, assignEngine } = mountServedControls();
		const control = controls.find((candidate) => candidate.name === name)!;
		connect();
		await hydrated();
		await change(app);
		await hydrated();
		const shown = control.shown(app);

		const container = await assignEngine();

		await expect.poll(() => container.getValue(name)).toEqual(value);
		await hydrated();
		expect(container.getValue(name)).toEqual(value);
		expect(control.shown(app)).toEqual(shown);
	},
);

test('text that is not a number yet stays in its input when the app assigns the engine', async () => {
	const { app, connect, assignEngine } = mountServedControls();
	connect();
	await hydrated();
	const number = input(app, 'se-number input');
	await userEvent.clear(number);
	await userEvent.type(number, '1e');
	await hydrated();
	expect(number.validity.badInput).toBe(true);

	const container = await assignEngine();
	await hydrated();

	expect(container.getValue('number') ?? '').toBe('');
	expect(number.validity.badInput).toBe(true);
});

test('what the user typed before the hosts upgraded stays when the app assigns the engine later', async () => {
	const { app, connect, assignEngine } = mountServedControls();
	input(app, 'input[name="input"]').value = 'Early';
	input(app, 'input[type="checkbox"][name="checkbox"]').checked = false;
	connect();
	await hydrated();

	const container = await assignEngine();

	await expect.poll(() => container.getValue('input')).toBe('Early');
	expect(container.getValue('checkbox')).toBe(false);
	expect(input(app, 'input[name="input"]').value).toBe('Early');
});

test('a field the user left alone takes its default when the app assigns the engine', async () => {
	const { app, connect, assignEngine } = mountServedControls();
	connect();
	await hydrated();
	await userEvent.fill(one(app, 'input[name="input"]'), 'Typed');

	const container = await assignEngine();

	await expect.poll(() => container.getValue('input')).toBe('Typed');
	expect(container.getValue('textarea')).toBe('Note');
	expect(container.getValue('number')).toBe(3);
	expect(container.getValue('select')).toBe('a');
});

test('a one-time code, a dropped file and a value of an array row stay when the app assigns the engine', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrMessagesHtml');
	document.body.append(app);
	onTestFinished(() => app.remove());
	await hydrated();
	const age = () => input(app, '.se-form-array__item input[type="number"]');
	await userEvent.fill(one(app, 'se-input-otp input'), '1');
	await userEvent.upload(input(app, 'se-drop-zone input'), new File(['a'], 'photo.png', { type: 'image/png' }));
	await userEvent.fill(age(), '12');
	await userEvent.tab();
	await hydrated();

	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	const form = app.querySelector('rui-form')!;
	await expect.poll(() => new FormController(form).container).toBeTruthy();
	const container = containerOf(form);

	await expect.poll(() => container.getValue('code')).toBe('1');
	expect((container.getValue('photo') as File[]).map((file) => file.name)).toEqual(['photo.png']);
	expect(container.getValue('guests')).toEqual([12]);
	expect(age().value).toBe('12');
});
