import { afterEach, describe, expect, test } from 'vitest';
import { createLayoutTheme, GRID_CONTENTS_CLASS, gridElement, type GridElement } from '@/index';

const frames: HTMLIFrameElement[] = [];

afterEach(() => {
	for (const frame of frames.splice(0)) frame.remove();
});

/** Makes an element in a document the way a plain DOM host does from the helper's result alone. */
function make(doc: Document, tag: string, element: GridElement, extra: Record<string, string> = {}): HTMLElement {
	const node = doc.createElement(tag);
	node.className = element.className;
	for (const [name, value] of Object.entries({ ...element.attributes, ...extra })) node.setAttribute(name, value);
	node.setAttribute('style', element.styleText);
	return node;
}

/**
 * Renders a page of cards, each an item that is its own container around a grid, in a frame of a given width.
 *
 * @remarks
 * The markup comes from {@link gridElement} and plain DOM calls only, so the test checks what the helper's output does.
 */
async function render(cardWidth: number, windowWidth: number) {
	const theme = createLayoutTheme({ grid: { query: 'container' } });
	const frame = document.createElement('iframe');
	frame.style.cssText = `width:${windowWidth}px;height:600px;border:0;display:block`;
	frame.srcdoc = `<!doctype html><html><head><style>body{margin:0}${theme.css}</style></head><body></body></html>`;
	frames.push(frame);
	await new Promise<void>((resolve) => {
		frame.addEventListener('load', () => resolve(), { once: true });
		document.body.append(frame);
	});
	const doc = frame.contentDocument;
	if (!doc) throw new Error('The frame has no document.');

	const page = make(doc, 'div', gridElement(theme, 'grid', { grid: { columns: 1, gap: 'none' } }));
	const card = make(doc, 'div', gridElement(theme, 'item-container', { grid: { span: 'all' } }));
	card.style.width = `${cardWidth}px`;
	const inner = make(
		doc,
		'div',
		gridElement(theme, 'grid', { grid: { columns: 1, gap: 'none', responsive: { md: { columns: 4 } } } }),
	);
	const cells = [1, 2, 3, 4].map(() => {
		const cell = make(doc, 'div', gridElement(theme, 'item', { grid: { span: 1 } }));
		cell.style.height = '20px';
		return cell;
	});
	inner.append(...cells);
	card.append(inner);
	page.append(card);
	doc.body.append(page);
	return { inner, cells, card, theme };
}

describe('the helper in a plain DOM host', () => {
	test('puts the neutral classes and the theme id on every element', async () => {
		const { inner, cells, card, theme } = await render(900, 1200);
		expect(card.classList.contains('se-grid-item') && card.classList.contains('se-grid-container')).toBe(true);
		expect(inner.classList.contains('se-grid')).toBe(true);
		expect(cells.every((cell) => cell.getAttribute('data-se-theme') === theme.id)).toBe(true);
	});

	test('an item container wide enough gives its grid the columns of md, whatever the window', async () => {
		const { inner, cells } = await render(900, 400);
		expect(getComputedStyle(inner).gridTemplateColumns.split(' ')).toHaveLength(4);
		expect(cells.map((cell) => Math.round(cell.getBoundingClientRect().top))).toEqual(
			cells.map(() => Math.round(cells[0]!.getBoundingClientRect().top)),
		);
	});

	test('an item container that is narrow gives its grid one column, whatever the window', async () => {
		const { inner, cells } = await render(360, 1400);
		expect(getComputedStyle(inner).gridTemplateColumns.split(' ')).toHaveLength(1);
		expect(cells[1]!.getBoundingClientRect().top).toBeGreaterThan(cells[0]!.getBoundingClientRect().top);
	});
});

describe('a box-less host', () => {
	const theme = createLayoutTheme();
	const mounted: HTMLElement[] = [];

	afterEach(() => {
		for (const element of mounted.splice(0)) element.remove();
	});

	/** Mounts a plain child of a host that has no box, in a 12-track grid or in a subgrid of one. */
	function mountHosted(subgrid: boolean) {
		const container = document.createElement('div');
		container.style.width = '1200px';
		const style = document.createElement('style');
		style.textContent = theme.css;
		const grid = make(
			document,
			'div',
			gridElement(theme, 'grid', { grid: { gap: 'none' }, elements: [{ grid: { width: 'half' } }] }),
		);
		const parent = subgrid ? make(document, 'div', gridElement(theme, 'grid', { subgrid: true })) : grid;
		if (subgrid) grid.append(parent);
		const host = document.createElement('div');
		host.className = GRID_CONTENTS_CLASS;
		host.style.display = 'contents';
		const child = document.createElement('div');
		child.style.height = '20px';
		host.append(child);
		parent.append(host);
		container.append(style, grid);
		document.body.append(container);
		mounted.push(container);
		return { grid, child };
	}

	test.each([
		['a 12-track grid', false],
		['a subgrid', true],
	])('lets its plain child span the full row of %s', (_case, subgrid) => {
		const { grid, child } = mountHosted(subgrid);
		expect(getComputedStyle(grid).gridTemplateColumns.split(' ')).toHaveLength(12);
		expect(child.getBoundingClientRect().width).toBe(grid.getBoundingClientRect().width);
	});
});
