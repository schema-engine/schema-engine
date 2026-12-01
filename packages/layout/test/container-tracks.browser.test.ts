import { afterEach, describe, expect, test } from 'vitest';
import { createLayoutTheme, gridElement, type GridElement } from '@/index';

const frames: HTMLIFrameElement[] = [];

afterEach(() => {
	for (const frame of frames.splice(0)) frame.remove();
});

function make(doc: Document, element: GridElement, css = ''): HTMLElement {
	const node = doc.createElement('div');
	node.className = element.className;
	for (const [name, value] of Object.entries(element.attributes)) node.setAttribute(name, value);
	node.setAttribute('style', `${element.styleText}${css}`);
	return node;
}

/**
 * Renders grids that follow their container, each in a wrapper of its own width and padding.
 *
 * @remarks
 * These check the facts the layout docs state about choosing between a subgrid and container-derived tracks.
 */
async function render(wrappers: Array<{ width: number; padding?: number; cells?: number }>) {
	const theme = createLayoutTheme({ grid: { query: 'container', breakpoints: { md: '48rem' } } });
	const frame = document.createElement('iframe');
	frame.style.cssText = 'width:1600px;height:600px;border:0;display:block';
	frame.srcdoc = `<!doctype html><html><head><style>body{margin:0}${theme.css}</style></head><body></body></html>`;
	frames.push(frame);
	await new Promise<void>((resolve) => {
		frame.addEventListener('load', () => resolve(), { once: true });
		document.body.append(frame);
	});
	const doc = frame.contentDocument;
	if (!doc) throw new Error('The frame has no document.');
	return wrappers.map(({ width, padding = 0, cells = 4 }) => {
		const wrapper = make(
			doc,
			gridElement(theme, 'container'),
			`box-sizing:border-box;width:${width}px;padding:0 ${padding}px`,
		);
		const grid = make(
			doc,
			gridElement(theme, 'grid', { grid: { columns: 1, gap: 'none', responsive: { md: { columns: 4 } } } }),
		);
		const items = Array.from({ length: cells }, (_, index) => {
			const item = make(doc, gridElement(theme, 'item'), 'height:20px');
			item.textContent = 'x'.repeat(index * 40);
			return item;
		});
		grid.append(...items);
		wrapper.append(grid);
		doc.body.append(wrapper);
		return { grid, items };
	});
}

const tracks = (grid: HTMLElement) => getComputedStyle(grid).gridTemplateColumns.split(' ').length;

describe('container-derived tracks', () => {
	test('grids in wrappers of equal width have the same column lines, whatever they hold', async () => {
		const [first, second] = await render([
			{ width: 800, cells: 4 },
			{ width: 800, cells: 8 },
		]);
		expect(tracks(first!.grid)).toBe(4);
		expect(first!.items.slice(0, 4).map((item) => item.getBoundingClientRect().left)).toEqual(
			second!.items.slice(0, 4).map((item) => item.getBoundingClientRect().left),
		);
	});

	test('the padding of the wrapper is not part of the width a breakpoint measures', async () => {
		const [bare, padded] = await render([{ width: 780 }, { width: 780, padding: 20 }]);
		expect(tracks(bare!.grid)).toBe(4);
		expect(tracks(padded!.grid)).toBe(1);
	});
});
