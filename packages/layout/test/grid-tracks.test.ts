import { describe, expect, test } from 'vitest';
import { GridLayoutConfigSchema, createLayoutTheme, getGridVariables, gridSpanIssues, gridTracksIssues } from '@/index';

const counts = { sm: 5, md: 7, lg: 9, xl: 11, '2xl': 13 } as const;
const tracks = { min: '6rem', gap: '0.5rem', counts } as const;
const theme = createLayoutTheme({ grid: { tracks } });
const variables = (grid: Parameters<typeof getGridVariables>[0]) => getGridVariables(grid, theme.grid, []);

describe('a theme that declares tracks', () => {
	test('derives each breakpoint as n tracks of min and n - 1 gaps', () => {
		expect(theme.grid.breakpoints).toEqual({ sm: '32rem', md: '45rem', lg: '58rem', xl: '71rem', '2xl': '84rem' });
	});

	test('queries the stylesheet at the derived widths', () => {
		for (const width of ['32rem', '45rem', '58rem', '71rem', '84rem']) {
			expect(theme.css).toContain(`(min-width:${width})`);
		}
	});

	test('derives in the unit min and gap share', () => {
		const pixels = createLayoutTheme({
			grid: { tracks: { min: '96px', gap: '8px', counts: { sm: 2, md: 3, lg: 4, xl: 5, '2xl': 6 } } },
		});
		expect(pixels.grid.breakpoints.sm).toBe('200px');
		expect(pixels.grid.breakpoints['2xl']).toBe('616px');
	});

	test.each([
		['units that differ', { min: '96px', gap: '0.5rem' }],
		['a zero gap in another unit', { min: '6rem', gap: '0px' }],
	])('rejects min and gap in %s, since converting would fix a root font size', (_name, lengths) => {
		expect(() => createLayoutTheme({ grid: { tracks: { ...tracks, ...lengths } } })).toThrowError(
			`Grid theme tracks.min ('${lengths.min}') and tracks.gap ('${lengths.gap}') must use one unit, so the breakpoints are computed without converting between px and rem or em; write the gap in ${lengths.min.replace(/[\d.]+/, '')}.`,
		);
	});

	test('accepts a zero gap written in the unit of min', () => {
		expect(createLayoutTheme({ grid: { tracks: { ...tracks, gap: '0rem' } } }).grid.breakpoints.sm).toBe('30rem');
	});

	test('keeps its tracks on the normalized theme', () => {
		expect(theme.grid.tracks).toEqual(tracks);
		expect(createLayoutTheme().grid.tracks).toBeUndefined();
	});

	test('is another theme than one with the same breakpoints and no tracks', () => {
		const plain = createLayoutTheme({ grid: { breakpoints: theme.grid.breakpoints } });
		expect(plain.id).not.toBe(theme.id);
	});

	test('is the same theme however the counts are ordered', () => {
		const reordered = createLayoutTheme({
			grid: { tracks: { ...tracks, counts: { '2xl': 13, xl: 11, lg: 9, md: 7, sm: 5 } } },
		});
		expect(reordered.id).toBe(theme.id);
	});

	test('refuses breakpoints beside it, in the type and at runtime', () => {
		expect(() =>
			createLayoutTheme({
				// @ts-expect-error a theme has one set of breakpoint widths, from one source
				grid: { tracks, breakpoints: { md: '50rem' } },
			}),
		).toThrowError(/'tracks' and 'breakpoints'/);
	});

	test.each([
		['a count that is not a whole number', { ...counts, md: 6.5 }, /counts\.md/],
		['a count below one', { ...counts, sm: 0 }, /counts\.sm/],
		['a missing count', { sm: 5, md: 7, lg: 9, xl: 11 }, /counts\.2xl/],
		['counts that fall', { ...counts, lg: 4 }, /tracks\.counts\.lg \(4\) is fewer than tracks\.counts\.md \(7\)/],
	])('rejects %s', (_name, bad, message) => {
		expect(() => createLayoutTheme({ grid: { tracks: { ...tracks, counts: bad as never } } })).toThrowError(
			message,
		);
	});

	test('rejects counts that fall where the derived widths would tie', () => {
		expect(() =>
			createLayoutTheme({ grid: { tracks: { min: '0.000001px', gap: '0px', counts: { ...counts, lg: 4 } } } }),
		).toThrowError(/tracks\.counts\.lg \(4\) is fewer than tracks\.counts\.md \(7\)/);
	});

	test('rejects a zero min, since a track needs a width', () => {
		expect(() => createLayoutTheme({ grid: { tracks: { ...tracks, min: '0rem' } } })).toThrowError(
			"Grid theme tracks.min must be longer than zero; received '0rem'.",
		);
	});

	test.each([
		['min', { ...tracks, min: 'var(--track)' }],
		['gap', { ...tracks, gap: 'calc(1rem)' }],
		['gap', { ...tracks, gap: '' }],
	])('rejects a %s that is not a px, rem or em length', (key, bad) => {
		expect(() => createLayoutTheme({ grid: { tracks: bad } })).toThrowError(new RegExp(`tracks\\.${key}`));
	});
});

describe('columns: tracks', () => {
	test('is the theme count at each breakpoint, and one track below the first', () => {
		expect(variables({ columns: 'tracks' })).toEqual({
			'--se-grid-template': 'repeat(1, minmax(0, 1fr))',
			'--se-grid-tracks': '1',
			'--se-grid-template-sm': 'repeat(5, minmax(0, 1fr))',
			'--se-grid-tracks-sm': '5',
			'--se-grid-template-md': 'repeat(7, minmax(0, 1fr))',
			'--se-grid-tracks-md': '7',
			'--se-grid-template-lg': 'repeat(9, minmax(0, 1fr))',
			'--se-grid-tracks-lg': '9',
			'--se-grid-template-xl': 'repeat(11, minmax(0, 1fr))',
			'--se-grid-tracks-xl': '11',
			'--se-grid-template-2xl': 'repeat(13, minmax(0, 1fr))',
			'--se-grid-tracks-2xl': '13',
		});
	});

	test('stops at the breakpoint where the grid sets its own columns', () => {
		const emitted = variables({ columns: 'tracks', responsive: { md: { columns: 4 } } });
		expect(emitted['--se-grid-tracks-sm']).toBe('5');
		expect(emitted['--se-grid-tracks-md']).toBe('4');
		expect(emitted['--se-grid-tracks-lg']).toBeUndefined();
		expect(emitted['--se-grid-tracks-2xl']).toBeUndefined();
	});

	test('starts at the breakpoint where the grid opts in', () => {
		const emitted = variables({ columns: 2, responsive: { lg: { columns: 'tracks' } } });
		expect(emitted['--se-grid-tracks']).toBe('2');
		expect(emitted['--se-grid-tracks-sm']).toBeUndefined();
		expect(emitted['--se-grid-tracks-lg']).toBe('9');
		expect(emitted['--se-grid-tracks-2xl']).toBe('13');
	});

	test('does not touch a grid that sets numbers or auto, which keep their meaning', () => {
		expect(variables({ columns: 4 })).toEqual({
			'--se-grid-template': 'repeat(4, minmax(0, 1fr))',
			'--se-grid-tracks': '4',
		});
		expect(variables({ columns: 'auto' })['--se-grid-tracks']).toBe('1');
	});

	test('has one track at every breakpoint under a theme that declares none, as validation reports', () => {
		const emitted = getGridVariables({ columns: 'tracks' }, createLayoutTheme().grid, []);
		expect(emitted['--se-grid-tracks']).toBe('1');
		expect(emitted['--se-grid-tracks-sm']).toBe('1');
		expect(emitted['--se-grid-tracks-2xl']).toBe('1');
	});

	test('is accepted by the schema, also per breakpoint', () => {
		expect(GridLayoutConfigSchema.safeParse({ columns: 'tracks' }).success).toBe(true);
		expect(GridLayoutConfigSchema.safeParse({ responsive: { md: { columns: 'tracks' } } }).success).toBe(true);
		expect(GridLayoutConfigSchema.safeParse({ columns: 'rows' }).success).toBe(false);
	});

	test('has a known count, so a span there is no issue', () => {
		expect(gridSpanIssues({ columns: 'tracks' }, [{ grid: { span: 7 } }])).toEqual([]);
	});
});

describe('gridTracksIssues', () => {
	const plain = createLayoutTheme().grid;

	test('has no issue when the theme declares tracks', () => {
		expect(gridTracksIssues({ columns: 'tracks', responsive: { md: { columns: 'tracks' } } }, theme.grid)).toEqual(
			[],
		);
	});

	test.each([[undefined], [{}], [{ columns: 3 }], [{ columns: 'auto', responsive: { md: { columns: 4 } } }]])(
		'has no issue for a grid that never asks for tracks (%j)',
		(grid) => {
			expect(gridTracksIssues(grid, plain)).toEqual([]);
		},
	);

	test('reports the columns key the author wrote when the theme declares no tracks', () => {
		const [issue, ...rest] = gridTracksIssues({ columns: 'tracks' }, plain);
		expect(rest).toEqual([]);
		expect(issue?.path).toEqual(['columns']);
		expect(issue?.message).toMatch(/^sets columns 'tracks'.*grid\.tracks/);
	});

	test('names the breakpoint that sets it, and reports the first one only', () => {
		const issues = gridTracksIssues(
			{ columns: 2, responsive: { md: { columns: 'tracks' }, xl: { columns: 'tracks' } } },
			plain,
		);
		expect(issues.map(({ path }) => path)).toEqual([['responsive', 'md', 'columns']]);
		expect(issues[0]?.message).toContain("at 'md'");
	});

	test('has no issue for a top-level tracks that responsive.default overrides', () => {
		expect(gridTracksIssues({ columns: 'tracks', responsive: { default: { columns: 3 } } }, plain)).toEqual([]);
	});

	test('reports a responsive.default tracks at its own key, over the top-level columns', () => {
		const issues = gridTracksIssues({ columns: 3, responsive: { default: { columns: 'tracks' } } }, plain);
		expect(issues.map(({ path }) => path)).toEqual([['responsive', 'default', 'columns']]);
		expect(issues[0]?.message).not.toContain(' at ');
	});

	test('reports the first slot whose effective columns are tracks, past an overridden top level', () => {
		const issues = gridTracksIssues(
			{ columns: 'tracks', responsive: { default: { columns: 2 }, md: { columns: 'tracks' } } },
			plain,
		);
		expect(issues.map(({ path }) => path)).toEqual([['responsive', 'md', 'columns']]);
	});

	test('ignores a value that is not a grid', () => {
		expect(gridTracksIssues('tracks', plain)).toEqual([]);
	});
});
