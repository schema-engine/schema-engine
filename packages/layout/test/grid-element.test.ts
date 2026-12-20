import { describe, expect, test } from 'vitest';
import {
	GRID_CLASS,
	GRID_CONTAINER_CLASS,
	GRID_ITEM_CLASS,
	GRID_SUBGRID_CLASS,
	createLayoutTheme,
	cssVariablesToText,
	getGridItemVariables,
	getGridVariables,
	gridElement,
} from '@/index';

const theme = createLayoutTheme();

describe('gridElement', () => {
	test('a container is the wrapper class and the theme id, with no style', () => {
		expect(gridElement(theme, 'container')).toEqual({
			className: GRID_CONTAINER_CLASS,
			attributes: { 'data-se-theme': theme.id },
			style: {},
			styleText: '',
		});
	});

	test('a grid is the grid class, the theme id and the variables of its config', () => {
		const grid = { columns: 4, gap: 'loose' } as const;
		const element = gridElement(theme, 'grid', { grid });
		expect(element.className).toBe(GRID_CLASS);
		expect(element.attributes).toEqual({ 'data-se-theme': theme.id });
		expect(element.style).toEqual(getGridVariables(grid, theme.grid, []));
		expect(element.styleText).toBe(cssVariablesToText(element.style));
	});

	test('a grid without config has no style, and elements are optional', () => {
		expect(gridElement(theme, 'grid')).toMatchObject({ className: GRID_CLASS, style: {}, styleText: '' });
		expect(gridElement(theme, 'grid', { grid: { columns: 2 } }).style).toEqual(
			getGridVariables({ columns: 2 }, theme.grid),
		);
	});

	test('the elements a grid places give it twelve tracks when they use named widths', () => {
		const element = gridElement(theme, 'grid', { elements: [{ grid: { width: 'half' } }] });
		expect(element.style['--se-grid-tracks']).toBe('12');
	});

	test('a subgrid is a grid on the parent tracks, with the subgrid class and no style', () => {
		expect(gridElement(theme, 'grid', { subgrid: true })).toMatchObject({
			className: `${GRID_CLASS} ${GRID_SUBGRID_CLASS}`,
			style: {},
			styleText: '',
		});
	});

	test('a placement-only item takes no block margin, at any breakpoint', () => {
		const grid = {
			span: 3,
			marginBlockStart: 'loose',
			marginBlockEnd: '8px',
			responsive: { md: { span: 2, marginBlockStart: '48px' } },
		} as const;
		expect(gridElement(theme, 'item', { grid, placementOnly: true }).style).toEqual(
			getGridItemVariables({ span: 3, responsive: { md: { span: 2 } } }),
		);
		expect(gridElement(theme, 'item', { grid, placementOnly: false }).style).toEqual(getGridItemVariables(grid));
	});

	test('an item is the item class, the theme id and the variables of its config', () => {
		const grid = { span: 3, marginBlockStart: 'loose' } as const;
		const element = gridElement(theme, 'item', { grid });
		expect(element.className).toBe(GRID_ITEM_CLASS);
		expect(element.attributes).toEqual({ 'data-se-theme': theme.id });
		expect(element.style).toEqual(getGridItemVariables(grid));
	});

	test('an item that sets subgrid takes the subgrid class its chain needs', () => {
		expect(gridElement(theme, 'item', { grid: { subgrid: true } }).className).toBe(
			`${GRID_ITEM_CLASS} ${GRID_SUBGRID_CLASS}`,
		);
	});

	test('an item container is both an item and the container its grid is measured against', () => {
		const element = gridElement(theme, 'item-container', { grid: { span: 4 } });
		expect(element.className).toBe(`${GRID_ITEM_CLASS} ${GRID_CONTAINER_CLASS}`);
		expect(element.style).toEqual(getGridItemVariables({ span: 4 }));
		expect(element.attributes).toEqual({ 'data-se-theme': theme.id });
	});

	test('an item without a grid config has no style', () => {
		expect(gridElement(theme, 'item').styleText).toBe('');
	});

	test('the id is the theme the element is given, so two themes do not share one', () => {
		const other = createLayoutTheme({ grid: { minColumnWidth: '10rem' } });
		expect(gridElement(other, 'item').attributes['data-se-theme']).toBe(other.id);
		expect(other.id).not.toBe(theme.id);
	});
});

describe('cssVariablesToText', () => {
	test('writes each custom property as a declaration, in order', () => {
		expect(cssVariablesToText({ '--a': '1', '--b': 'var(--c, 2)' })).toBe('--a:1;--b:var(--c, 2);');
	});

	test('skips an undefined value and writes nothing for no variables', () => {
		expect(cssVariablesToText({ '--a': undefined, '--b': 'x' })).toBe('--b:x;');
		expect(cssVariablesToText({})).toBe('');
	});
});
