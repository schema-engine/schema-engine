import { afterEach, describe, expect, test } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import { page } from 'vitest/browser';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import '@/styles/hosts.css';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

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

/** The block margins of an element and of every box around it, up to the form grid it is placed on. */
function marginsOnGrid(element: Element) {
	let start = 0;
	let end = 0;
	for (let node: Element | null = element; node && !node.matches('.se-form-grid'); node = node.parentElement) {
		const computed = getComputedStyle(node);
		start += Number.parseFloat(computed.marginTop);
		end += Number.parseFloat(computed.marginBottom);
	}
	return { start, end };
}

describe('a constrained element takes the block margins of its grid config once', () => {
	const constraints = [{ $type: 'hide', field: 'city', operator: 'equals', value: 'never' }];
	const grid = {
		marginBlockStart: '32px',
		marginBlockEnd: '16px',
		responsive: { md: { marginBlockStart: '48px' } },
	};

	test.each([
		['the submit button', submit({ constraints, grid }), 'button[type="submit"]'],
		['a field', { $type: 'input', name: 'street', label: 'Street', constraints, grid }, 'input[name="street"]'],
		[
			'a container',
			{
				$type: 'fieldSet',
				name: 'address',
				constraints,
				grid,
				elements: [{ $type: 'input', name: 'street', label: 'Street' }],
			},
			'.se-fieldset',
		],
	])('%s', async (_case, element, selector) => {
		await page.viewport(1280, 720);
		const host = await mount([element]);
		await expect.poll(() => host.querySelector(selector)).toBeTruthy();
		const target = host.querySelector(selector)!;
		const item = selector.startsWith('input') ? target.closest('.se-form-field')! : target;

		expect(marginsOnGrid(item)).toEqual({ start: 48, end: 16 });
	});
});
