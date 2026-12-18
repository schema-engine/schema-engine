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
