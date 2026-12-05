import { afterEach, describe, expect, test } from 'vitest';
import { createLayoutTheme, gridElement, type GridElement, type LayoutTheme } from '@/index';

const frames: HTMLIFrameElement[] = [];

afterEach(() => {
	for (const frame of frames.splice(0)) frame.remove();
});

/**
 * Opens a frame with the host's stylesheet, then injects the theme's sheet after it, as a renderer does at runtime.
 *
 * @param hostCss The host's own rules, loaded before the theme sheet.
 */
async function open(theme: LayoutTheme, hostCss: string, width = 1200): Promise<Document> {
	const frame = document.createElement('iframe');
	frame.style.cssText = `width:${width}px;height:600px;border:0;display:block`;
	frame.srcdoc = `<!doctype html><html><head><style>body{margin:0}${hostCss}</style></head><body></body></html>`;
	frames.push(frame);
	await new Promise<void>((resolve) => {
		frame.addEventListener('load', () => resolve(), { once: true });
		document.body.append(frame);
	});
	const doc = frame.contentDocument;
	if (!doc) throw new Error('The frame has no document.');
	const sheet = doc.createElement('style');
	sheet.textContent = theme.css;
	doc.head.append(sheet);
	return doc;
}

function make(doc: Document, tag: string, element: GridElement, className = ''): HTMLElement {
	const node = doc.createElement(tag);
	node.className = `${element.className} ${className}`.trim();
	for (const [name, value] of Object.entries(element.attributes)) node.setAttribute(name, value);
	node.setAttribute('style', element.styleText);
	return node;
}

/** A 12-column grid holding a field with a host class, an unplaced button item, and a plain child that is no item. */
function render(doc: Document, theme: LayoutTheme) {
	const grid = make(doc, 'div', gridElement(theme, 'grid', { grid: { columns: 12, gap: 'none' } }));
	const field = make(doc, 'div', gridElement(theme, 'item', { grid: { span: 12 } }), 'field');
	const button = make(doc, 'div', gridElement(theme, 'item'), 'submit');
	grid.append(field, button);
	doc.body.append(grid);
	return { grid, field, button };
}

const HOST_RULES = '.field{display:flex;flex-direction:column}.submit{grid-column:1/-1}';

describe('host rules and the theme sheet on the same element', () => {
	test('a host rule in a layer listed after schema-engine wins over the theme sheet', async () => {
		const theme = createLayoutTheme();
		const doc = await open(theme, `@layer schema-engine, components;@layer components{${HOST_RULES}}`);
		const { grid, field, button } = render(doc, theme);
		expect(getComputedStyle(field).display).toBe('flex');
		expect(button.getBoundingClientRect().width).toBe(grid.getBoundingClientRect().width);
	});

	test('an unlayered host rule wins over the theme sheet', async () => {
		const theme = createLayoutTheme();
		const doc = await open(theme, HOST_RULES);
		const { grid, field, button } = render(doc, theme);
		expect(getComputedStyle(field).display).toBe('flex');
		expect(button.getBoundingClientRect().width).toBe(grid.getBoundingClientRect().width);
	});

	test('a theme with its own layer name puts the sheet in that layer', async () => {
		const theme = createLayoutTheme({ layer: 'vendor.grid' });
		const doc = await open(theme, `@layer vendor, components;@layer components{${HOST_RULES}}`);
		const { grid, field, button } = render(doc, theme);
		expect(getComputedStyle(field).display).toBe('flex');
		expect(button.getBoundingClientRect().width).toBe(grid.getBoundingClientRect().width);
	});
});

describe('the display of an item', () => {
	test('an item that sets no hidden keeps the display of its own element', async () => {
		const theme = createLayoutTheme();
		const doc = await open(theme, '');
		const item = make(doc, 'span', gridElement(theme, 'item', { grid: { span: 2 } }));
		doc.body.append(item);
		expect(getComputedStyle(item).display).toBe('inline');
	});

	test('an item hidden from md hides there over a host display, and keeps the host display below md', async () => {
		const theme = createLayoutTheme();
		const config = { grid: { responsive: { md: { hidden: true } } } };
		const display = async (width: number) => {
			const doc = await open(theme, '.field{display:flex}', width);
			const item = make(doc, 'div', gridElement(theme, 'item', config), 'field');
			doc.body.append(item);
			return getComputedStyle(item).display;
		};
		expect(await display(767)).toBe('flex');
		expect(await display(768)).toBe('none');
		expect(await display(1600)).toBe('none');
	});

	test('hidden false at lg shows the item again in its own display from lg up', async () => {
		const theme = createLayoutTheme();
		const config = { grid: { responsive: { md: { hidden: true }, lg: { hidden: false } } } };
		const display = async (width: number) => {
			const doc = await open(theme, '', width);
			const item = make(doc, 'span', gridElement(theme, 'item', config));
			doc.body.append(item);
			return getComputedStyle(item).display;
		};
		expect([await display(767), await display(1023), await display(1024)]).toEqual(['inline', 'none', 'inline']);
	});

	test('in a container theme an item hides by the width of its grid container, not of the window', async () => {
		const theme = createLayoutTheme({ grid: { query: 'container' } });
		const doc = await open(theme, '', 1600);
		const container = make(doc, 'div', gridElement(theme, 'container'));
		container.style.width = '500px';
		const grid = make(doc, 'div', gridElement(theme, 'grid'));
		const item = make(
			doc,
			'div',
			gridElement(theme, 'item', { grid: { responsive: { default: { hidden: true } } } }),
		);
		const shown = make(doc, 'div', gridElement(theme, 'item', { grid: { responsive: { md: { hidden: true } } } }));
		grid.append(item, shown);
		container.append(grid);
		doc.body.append(container);
		expect([getComputedStyle(item).display, getComputedStyle(shown).display]).toEqual(['none', 'block']);
	});
});

describe('a child of the grid with no placement', () => {
	test('spans the row of a grid whose items use named widths, item or not', async () => {
		const theme = createLayoutTheme();
		const doc = await open(theme, '');
		const elements = [{ grid: { width: 'half' as const } }];
		const grid = make(doc, 'div', gridElement(theme, 'grid', { grid: { gap: 'none' }, elements }));
		const half = make(doc, 'div', gridElement(theme, 'item', elements[0]));
		const item = make(doc, 'div', gridElement(theme, 'item'));
		const plain = doc.createElement('button');
		grid.append(half, item, plain);
		doc.body.append(grid);
		const row = grid.getBoundingClientRect().width;
		expect(half.getBoundingClientRect().width).toBe(row / 2);
		expect(item.getBoundingClientRect().width).toBe(row);
		expect(plain.getBoundingClientRect().width).toBe(row);
	});

	test('takes the next track of a grid with a column count, item or not', async () => {
		const theme = createLayoutTheme();
		const doc = await open(theme, '');
		const grid = make(doc, 'div', gridElement(theme, 'grid', { grid: { columns: 2, gap: 'none' } }));
		const item = make(doc, 'div', gridElement(theme, 'item'));
		const plain = doc.createElement('div');
		grid.append(item, plain);
		doc.body.append(grid);
		const row = grid.getBoundingClientRect().width;
		expect([item, plain].map((node) => node.getBoundingClientRect().width)).toEqual([row / 2, row / 2]);
		expect(plain.getBoundingClientRect().top).toBe(item.getBoundingClientRect().top);
	});
});
