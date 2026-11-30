import { describe, expect, test } from 'vitest';
import { createLayoutTheme, gridElement } from '@schema-engine/layout';
import { mergeFieldGridHost } from '@/hooks/grid-styles';

describe('mergeFieldGridHost', () => {
	const theme = createLayoutTheme({ grid: { breakpoints: { md: '50rem' } } });

	test('gives the classes, theme id and style of the item gridElement writes, with the host style on top', () => {
		const grid = { span: 3 } as const;
		const item = gridElement(theme, 'item', { grid });
		expect(mergeFieldGridHost(grid, { color: 'red' }, theme)).toEqual({
			className: item.className,
			themeId: theme.id,
			style: { ...item.style, color: 'red' },
		});
	});

	test('marks a host that sets grid.subgrid with the subgrid class its chain needs', () => {
		expect(mergeFieldGridHost({ subgrid: true }, undefined, theme).className).toBe(
			gridElement(theme, 'item', { grid: { subgrid: true } }).className,
		);
	});
});
