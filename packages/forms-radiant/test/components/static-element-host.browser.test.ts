import { afterEach, describe, expect, test } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { page } from 'vitest/browser';
import { FormRenderer } from '@/components/internals/form-renderer';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import * as z from 'zod/mini';
import { BaseStaticSchema, createFormEngine, defineDerivation, defineStatic } from '@schema-engine/forms';
import { FieldSetConfigSchema } from '@schema-engine/forms/default-elements';
import { FieldSetRegistration } from '@/elements/inputs/form-fieldset.registration';
import { schemaFormRegistrations } from '@/registrations';
import '@/styles/hosts.css';

afterEach(() => document.body.replaceChildren());

const shout = defineDerivation({
	$type: 'shout',
	metadata: { name: 'Shout' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string() }),
	output: z.string(),
	derive: ({ inputs }) => inputs.word.toUpperCase(),
});

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('readout'), text: z.optional(z.string()) }),
	bindable: ['text'],
	render: ({ text }) => jsx('output', { children: text ?? '' }),
});

/** A static that renders no box of its own: text, or several roots. */
const bare = defineStatic({
	$type: 'bare',
	metadata: { name: 'Bare', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('bare'), roots: z.number() }),
	render: ({ roots }) =>
		roots === 0 ? 'only text' : Array.from({ length: roots }, (_, root) => jsx('p', { children: `root ${root}` })),
});

/** A fieldset that renders its children last to first. */
const reversed = {
	...FieldSetRegistration,
	$type: 'reversed' as const,
	schema: z.extend(FieldSetConfigSchema, { $type: z.literal('reversed') }),
	render: (config: Parameters<typeof FieldSetRegistration.render>[0]) =>
		FieldSetRegistration.render({ ...config, elements: config.elements.toReversed() }),
};

const engine = createFormEngine({
	elements: [...schemaFormRegistrations, readout, bare, reversed],
	derivations: [shout],
});

async function mount(elements: unknown[], form: Record<string, unknown> = {}) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = engine.validateForm({
		...form,
		id: 'static-host',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'input', id: 'city', name: 'city', label: 'City' }, ...elements],
			},
		],
	});
	createRoot(host).render(FormRenderer({ config, engine, onSubmit: async () => undefined }));
	await expect.poll(() => host.querySelector('input[name="city"]')).toBeTruthy();
	return host;
}

const submit = (extra: Record<string, unknown>) => ({ $type: 'submit', id: 'send', label: 'Send', ...extra });
const button = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button[type="submit"]')!;

describe('the submit button takes its place on the form grid', () => {
	test('applies its style and grid config', async () => {
		const host = await mount([
			submit({ style: { '--submit-accent': 'tomato' }, grid: { marginBlockStart: '32px', justifySelf: 'end' } }),
		]);
		await expect.poll(() => button(host)).toBeTruthy();

		const computed = getComputedStyle(button(host));
		expect(computed.getPropertyValue('--submit-accent')).toBe('tomato');
		expect(computed.marginTop).toBe('32px');
		expect(computed.justifySelf).toBe('end');
	});

	test('is hidden where its grid config hides it', async () => {
		await page.viewport(1280, 720);
		const host = await mount([submit({ grid: { responsive: { md: { hidden: true } } } })]);
		await expect.poll(() => button(host)).toBeTruthy();

		expect(getComputedStyle(button(host)).display).toBe('none');
	});

	test.each([
		['nothing', {}, []],
		['a class', { className: 'author-submit' }, ['author-submit']],
		['a style', { style: { '--submit-accent': 'tomato' } }, []],
	])('is not a grid item with %s and no grid config', async (_case, extra, classes) => {
		const host = await mount([submit(extra)]);
		await expect.poll(() => button(host)).toBeTruthy();

		expect([...button(host).classList].filter((name) => !name.startsWith('rui-'))).toEqual(classes);
		expect(button(host).hasAttribute('data-se-theme')).toBe(false);
	});

	test('keeps its own class as a grid item', async () => {
		const host = await mount([submit({ className: 'author-submit', grid: { justifySelf: 'end' } })]);
		await expect.poll(() => button(host)).toBeTruthy();

		expect([...button(host).classList]).toEqual(
			expect.arrayContaining(['author-submit', 'se-form-field', 'se-grid-item']),
		);
	});

	test.each([
		['nothing', {}],
		['only a style', { style: { '--submit-accent': 'tomato' } }],
	])('keeps a full row of a subgrid with %s', async (_case, extra) => {
		const host = await mount(
			[
				{
					$type: 'fieldSet',
					name: 'address',
					grid: { subgrid: true },
					elements: [{ $type: 'input', id: 'street', name: 'street', label: 'Street' }, submit(extra)],
				},
			],
			{ grid: { columns: 2 } },
		);
		await expect.poll(() => button(host)).toBeTruthy();
		const street = host.querySelector('input[name="address.street"]')!;

		expect(getComputedStyle(button(host)).gridColumn).toBe('1 / -1');
		expect(button(host).getBoundingClientRect().top).toBeGreaterThanOrEqual(street.getBoundingClientRect().bottom);
	});
});

/** The grid items from `element` up to the form grid it is placed on, itself included. */
function itemsOnGrid(element: Element) {
	const items: Element[] = [];
	for (let node: Element | null = element; node && !node.matches('.se-form-grid'); node = node.parentElement) {
		if (node.matches('.se-grid-item')) items.push(node);
	}
	return items;
}

const never = [{ $type: 'hide', field: 'city', operator: 'equals', value: 'never' }];
const grid = {
	marginBlockStart: '32px',
	marginBlockEnd: '16px',
	responsive: { md: { marginBlockStart: '48px' } },
};

describe('an element is one grid box, constrained or not', () => {
	const elements = [
		['the submit button', submit({ grid }), 'button[type="submit"]'],
		['a field', { $type: 'input', name: 'street', label: 'Street', grid }, 'input[name="street"]'],
		[
			'a fieldset',
			{
				$type: 'fieldSet',
				name: 'address',
				grid,
				elements: [{ $type: 'input', name: 'street', label: 'Street' }],
			},
			'.se-fieldset',
		],
		[
			'an array',
			{ $type: 'arrayElements', name: 'rows', grid, elements: [{ $type: 'input', name: 'item' }] },
			'se-form-array',
		],
	] as const;

	test.each(
		elements.flatMap(([name, element, selector]) => [
			[name, element, selector],
			[`a constrained ${name.replace(/^(an?|the) /, '')}`, { ...element, constraints: never }, selector],
		]),
	)('%s', async (_case, element, selector) => {
		await page.viewport(1280, 720);
		const host = await mount([element]);
		await expect.poll(() => host.querySelector(selector)).toBeTruthy();
		const items = itemsOnGrid(host.querySelector(selector)!);

		expect(items).toHaveLength(1);
		const computed = getComputedStyle(items[0]!);
		expect([computed.marginTop, computed.marginBottom]).toEqual(['48px', '16px']);
	});
});

describe('an element inside a host', () => {
	test.each([
		['a bound element', { $type: 'readout', id: 'out', text: { $from: 'loud' } }],
		['a constrained element', { $type: 'readout', id: 'out', text: 'as written', constraints: never }],
	])('%s with no grid config keeps a full row of a subgrid', async (_case, element) => {
		const host = await mount(
			[
				{
					$type: 'fieldSet',
					name: 'address',
					grid: { subgrid: true },
					elements: [{ $type: 'input', id: 'street', name: 'street', label: 'Street' }, element],
				},
			],
			{ grid: { columns: 2 }, derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'city' } }] },
		);
		await expect.poll(() => host.querySelector('output')).toBeTruthy();
		const output = host.querySelector('output')!;
		const fields = output.closest('.se-fieldset__fields')!;

		expect(output.getBoundingClientRect().width).toBe(fields.getBoundingClientRect().width);
	});

	test.each([
		['text', 0],
		['several roots', 2],
	])('a constrained element that renders %s hides whole and shows again', async (_case, roots) => {
		const host = await mount([
			{
				$type: 'bare',
				id: 'bare',
				roots,
				constraints: [{ $type: 'hide', field: 'city', operator: 'equals', value: 'x' }],
			},
		]);
		const city = host.querySelector<HTMLInputElement>('input[name="city"]')!;
		const type = (value: string) => {
			city.value = value;
			city.dispatchEvent(new Event('input', { bubbles: true }));
		};
		const step = host.querySelector<HTMLElement>('.se-form-grid')!;
		const shown = () => /only text|root 0/.test(step.innerText);
		await expect.poll(shown).toBe(true);
		type('x');
		await expect.poll(shown).toBe(false);
		type('');
		await expect.poll(shown).toBe(true);
	});
});

describe('the submit button follows a disable constraint', () => {
	const disable = [{ $type: 'disable', field: 'city', operator: 'equals', value: 'lock' }];
	const street = { $type: 'input', id: 'street', name: 'street', label: 'Street' };

	test.each([
		['at the top level', [submit({ constraints: disable })], 1],
		[
			'inside a fieldset a constraint disables',
			[
				{
					$type: 'fieldSet',
					id: 'address',
					name: 'address',
					constraints: disable,
					elements: [street, submit({})],
				},
			],
			1,
		],
		[
			'without an id, beside another',
			[
				{
					$type: 'fieldSet',
					id: 'address',
					name: 'address',
					constraints: disable,
					elements: [street, { $type: 'submit', label: 'First' }, { $type: 'submit', label: 'Second' }],
				},
			],
			2,
		],
	])('%s', async (_case, elements, count) => {
		const host = await mount(elements);
		const city = host.querySelector<HTMLInputElement>('input[name="city"]')!;
		const type = (value: string) => {
			city.value = value;
			city.dispatchEvent(new Event('input', { bubbles: true }));
		};
		const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
		const state = () => buttons().map((element) => [element.textContent?.trim(), element.disabled]);
		await expect.poll(() => buttons().length).toBe(count);
		const enabled = state();
		expect(enabled.map(([, disabled]) => disabled)).not.toContain(true);

		type('lock');
		await expect.poll(state).toEqual(enabled.map(([label]) => [label, true]));
		type('open');
		await expect.poll(state).toEqual(enabled);
		type('lock');
		await expect.poll(state).toEqual(enabled.map(([label]) => [label, true]));
	});

	const twoWithoutId = (type = 'fieldSet') => ({
		$type: type,
		id: 'address',
		name: 'address',
		constraints: disable,
		elements: [street, { $type: 'submit', label: 'First' }, { $type: 'submit', label: 'Second' }],
	});

	test.each([
		['that moved in the document', twoWithoutId(), true],
		['of a container that renders its children in another order', twoWithoutId('reversed'), false],
	])('without an id, among the buttons %s, each stays the button it was', async (_case, element, move) => {
		const host = await mount([element]);
		const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
		await expect.poll(() => buttons().length).toBe(2);
		const [first, second] = [...host.querySelectorAll('se-live-element')];
		if (move) second!.after(first!);
		const city = host.querySelector<HTMLInputElement>('input[name="city"]')!;
		city.value = 'lock';
		city.dispatchEvent(new Event('input', { bubbles: true }));

		await expect
			.poll(() => buttons().map((button) => [button.textContent?.trim(), button.disabled]))
			.toEqual([
				['Second', true],
				['First', true],
			]);
	});

	const whenLocked = [{ $type: 'disable', field: 'flag', operator: 'equals', value: 'lock' }];
	test.each([
		['on the button', submit({ constraints: whenLocked })],
		[
			'on a fieldset around a button with no id',
			{
				$type: 'fieldSet',
				id: 'group',
				name: 'group',
				constraints: [{ ...whenLocked[0], field: '$.city' }],
				elements: [street, { $type: 'submit', label: 'Send' }],
			},
		],
	])('in the row of an array, with the constraint %s', async (_case, element) => {
		const host = await mount([
			{
				$type: 'arrayElements',
				id: 'rows',
				name: 'rows',
				initialValues: { flag: '' },
				elements: [{ $type: 'input', id: 'flag', name: 'flag', label: 'Flag', defaultValue: '' }, element],
			},
		]);
		host.querySelector<HTMLButtonElement>('.se-form-array__add')!.click();
		const inputs = (name: string) => [
			...host.querySelectorAll<HTMLInputElement>(
				name === 'city' ? 'input[name="city"]' : `input[name$=".${name}"]`,
			),
		];
		const disabled = () =>
			[...host.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].map((button) => button.disabled);
		await expect.poll(() => inputs('flag').length).toBeGreaterThan(1);
		const rows = inputs('flag').length;
		const own = element.$type === 'submit';
		const type = (value: string) => {
			const input = own ? inputs('flag')[rows - 1]! : inputs('city')[0]!;
			input.value = value;
			input.dispatchEvent(new Event('input', { bubbles: true }));
		};

		type('lock');
		await expect.poll(disabled).toEqual(Array.from({ length: rows }, (_, row) => !own || row === rows - 1));
		type('open');
		await expect.poll(disabled).toEqual(Array.from({ length: rows }, () => false));
	});
});
