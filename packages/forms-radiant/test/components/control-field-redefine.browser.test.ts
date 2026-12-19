import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import '@/styles/appearance.css';
import '@/styles/hosts.css';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createRoot } from '@ecopages/jsx/client';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import { FormRenderer } from '@schema-engine/forms-radiant';
import { defineControlField, type ControlFieldProps } from '@schema-engine/forms-radiant/primitives';
import { acmeElements, acmeRenders, createAcmeEngine } from '../support/acme-controls';
import { containerOf, fieldOf } from './mount-field';

afterEach(() => document.body.replaceChildren());

const engine = createAcmeEngine();
/** Where a tag's class keeps its definition: the one way to see which elements it holds. */
const definitionKey = Symbol.for('@schema-engine/forms-radiant.controlField');
const startValues = { one: 2, many: [1, 3], team: 3, channel: 2, topics: [1, 2], volume: 4 };

async function mount(elements: readonly Record<string, unknown>[] = acmeElements, parent: Node = document.body) {
	const config = engine.validateForm({
		id: 'acme',
		steps: [{ id: 'main', title: 'Main', elements: [...elements, { $type: 'submit', label: 'Send' }] }],
	});
	const host = document.createElement('div');
	parent.appendChild(host);
	const onSubmit = vi.fn();
	createRoot(host).render(FormRenderer({ config, engine, onSubmit, defaultValues: startValues }));
	await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
	const first = host.querySelector<HTMLElement>('se-field')!;
	await expect.poll(() => containerOf(first)).toBeTruthy();
	const container = containerOf(first);
	await expect.poll(() => container.getSnapshot().values).toEqual(startValues);
	return { host, container, onSubmit, values: () => container.getSnapshot().values };
}

/** Defines each tag again with its markup inside `version`, as saving the file of a design system's widgets does. */
function redefine(version: string) {
	const around =
		<K extends keyof ControlFieldProps>(control: K) =>
		(props: ControlFieldProps[K]) =>
			jsx('section', { class: version, children: acmeRenders[control](props) });
	defineControlField('acme-select', { control: 'select', render: around('select') });
	defineControlField('acme-combobox', { control: 'combobox', render: around('combobox') });
	defineControlField('acme-radio', { control: 'radio', render: around('radio') });
	defineControlField('acme-checks', { control: 'checkbox-group', render: around('checkbox-group') });
	defineControlField('acme-slider', { control: 'slider', render: around('slider') });
}

function one(host: HTMLElement, name: string, selector: string) {
	const found = fieldOf(host, name).querySelectorAll<HTMLElement>(selector);
	expect(found, `${name} ${selector}`).toHaveLength(1);
	return found[0]!;
}

const input = (host: HTMLElement, name: string, selector: string) => one(host, name, selector) as HTMLInputElement;

/** The text of the elements an ARIA attribute such as `aria-labelledby` lists. */
const textOf = (ids: string | null) =>
	(ids ?? '')
		.split(' ')
		.map((id) => document.getElementById(id)?.textContent ?? '')
		.join(' ');

/** A tag of one paragraph, to tell which markup its element shows. */
const defineMoved = (version: string) =>
	defineControlField('acme-moved', {
		control: 'slider',
		render: () => jsx('p', { class: version, children: 'markup' }),
	});

/** The elements the tag of `defineMoved` holds. */
const heldElements = () =>
	[...Reflect.get(customElements.get('acme-moved')!, definitionKey).connected] as HTMLElement[];

describe('a control field defined again with the same control', () => {
	test('re-renders the fields on the page, which keep their value and go on taking the user input', async () => {
		const { host, values, onSubmit } = await mount();

		redefine('second');

		await expect.poll(() => host.querySelectorAll('section.second')).toHaveLength(acmeElements.length);
		for (const [name, control] of [
			['one', 'rui-select'],
			['many', 'rui-select'],
			['team', 'rui-combobox'],
			['channel', 'rui-radio-group'],
			['topics', 'rui-checkbox-group'],
			['volume', 'rui-slider'],
		] as const) {
			one(host, name, `section.second ${control}`);
			one(host, name, control);
		}
		expect(values()).toEqual(startValues);
		const chips = () =>
			[...fieldOf(host, 'many').querySelectorAll<HTMLElement>('[data-tag]')]
				.filter((chip) => chip.checkVisibility())
				.map((chip) => chip.dataset.value);
		await expect.poll(chips).toEqual(['1', '3']);
		await expect.poll(() => one(host, 'one', '[data-select-value]').textContent).toContain('Two');
		await expect.poll(() => input(host, 'team', '[data-combobox-input]').value).toBe('Three');
		expect(input(host, 'channel', 'input[value="2"]').checked).toBe(true);
		expect(input(host, 'topics', 'input[value="1"]').checked).toBe(true);
		await expect.poll(() => one(host, 'volume', '[data-thumb="value"]').getAttribute('aria-valuenow')).toBe('4');

		await userEvent.click(one(host, 'one', '[data-select-trigger]'));
		await userEvent.click(one(host, 'one', '[role="option"][data-value="3"]'));
		await userEvent.click(one(host, 'channel', 'label:has(input[value="1"])'));
		await userEvent.click(one(host, 'topics', 'label:has(input[value="3"])'));
		one(host, 'volume', '[data-thumb="value"]').focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(values).toEqual({ ...startValues, one: 3, channel: 1, topics: [1, 2, 3], volume: 5 });
		host.querySelector<HTMLElement>('[type="submit"]')!.click();
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	});

	test('keeps the label, the required mark and the error of each field on the control it re-renders', async () => {
		const { host, container } = await mount(
			acmeElements.map((element) => ({ ...element, rules: [{ $type: 'required', message: 'Choose one' }] })),
		);
		for (const [name, empty] of Object.entries({ one: '', team: '', channel: '', topics: [], volume: undefined })) {
			container.setValue(name, empty);
		}
		await container.validate();
		const marks = () =>
			[
				['one', '[data-select-trigger]'],
				['team', '[data-combobox-input]'],
				['channel', '[role="radiogroup"]'],
				['topics', '[data-checkbox-group-root]'],
				['topics', 'input[value="1"]'],
				['volume', '[data-thumb="value"]'],
			].map(([name, selector]) => {
				const target = one(host, name!, selector!);
				return {
					name: textOf(target.getAttribute('aria-labelledby')),
					description: textOf(target.getAttribute('aria-describedby')),
					invalid: target.getAttribute('aria-invalid'),
					required: target.getAttribute('aria-required'),
				};
			});
		await expect.poll(() => marks()[0]).toMatchObject({ invalid: 'true', required: 'true' });
		await expect.poll(() => marks()[0]!.description).toContain('Choose one');
		const before = marks();

		redefine('third');
		await expect.poll(() => host.querySelectorAll('section.third')).toHaveLength(acmeElements.length);

		await expect.poll(marks).toEqual(before);
	});

	test('re-renders the fields inside a shadow root', async () => {
		const outer = document.createElement('div');
		document.body.append(outer);
		const { host } = await mount(acmeElements, outer.attachShadow({ mode: 'open' }));

		redefine('shadowed');

		await expect.poll(() => host.querySelectorAll('section.shadowed')).toHaveLength(acmeElements.length);
	});

	test('holds an element only while it is on the page, and re-renders it when it comes back', async () => {
		defineMoved('first');
		const element = document.createElement('acme-moved');
		document.body.append(element);
		await expect.poll(() => element.querySelector('p.first')).toBeTruthy();
		expect(heldElements()).toEqual([element]);

		element.remove();
		expect(heldElements()).toEqual([]);
		defineMoved('second');
		document.body.append(element);

		expect(heldElements()).toEqual([element]);
		await expect.poll(() => element.querySelector('p.second')).toBeTruthy();
	});

	test('renders a field mounted afterwards with the new markup', async () => {
		redefine('fourth');

		const { host } = await mount();

		await expect.poll(() => host.querySelectorAll('section.fourth')).toHaveLength(acmeElements.length);
	});
});

describe('a control field defined again with another control', () => {
	test('throws, naming the tag and both controls, and keeps the markup it had', async () => {
		redefine('kept');

		expect(() => defineControlField('acme-select', { control: 'combobox', render: () => null })).toThrow(
			/'acme-select'.*'select'.*'combobox'/,
		);

		const { host } = await mount();
		await expect.poll(() => host.querySelectorAll('section.kept')).toHaveLength(acmeElements.length);
	});
});
