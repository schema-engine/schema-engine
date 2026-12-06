import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import {
	areaClaimIssues,
	areaTemplateIssues,
	ElementGridConfigSchema,
	elementIsSubgrid,
	subgridPlacementIssue,
} from '@/index';

const accepts = (grid: Record<string, unknown>) => z.safeParse(ElementGridConfigSchema, grid).success;

describe('grid line numbers', () => {
	test('column and row take a whole line number other than 0, or a CSS line value as text, at every breakpoint', () => {
		for (const key of ['column', 'row'] as const) {
			for (const line of [2, -1, '1 / 3', 'span 2']) {
				expect(accepts({ [key]: line }), `${key} ${line}`).toBe(true);
			}
			for (const line of [1.5, 0, -0.5]) {
				expect(accepts({ [key]: line }), `${key} ${line}`).toBe(false);
				expect(accepts({ responsive: { md: { [key]: line } } }), `responsive ${key} ${line}`).toBe(false);
			}
		}
	});
});

describe('subgrid placement', () => {
	test('elementIsSubgrid reads only the top-level flag', () => {
		expect(elementIsSubgrid({ grid: { subgrid: true } })).toBe(true);
		expect(elementIsSubgrid({ grid: { subgrid: false } })).toBe(false);
		expect(elementIsSubgrid({ grid: { width: 'half' } })).toBe(false);
		expect(elementIsSubgrid({})).toBe(false);
		expect(elementIsSubgrid(undefined)).toBe(false);
	});

	test('a subgrid that only hides or spaces itself has no issue', () => {
		const element = {
			grid: {
				subgrid: true,
				row: 2,
				alignSelf: 'start',
				marginBlockStart: 'loose',
				responsive: { md: { hidden: true } },
			},
		};
		expect(subgridPlacementIssue(element)).toBeUndefined();
	});

	test('an element that is not a subgrid has no issue whatever it places', () => {
		expect(subgridPlacementIssue({ grid: { width: 'half', column: 2 } })).toBeUndefined();
	});

	test.each(['width', 'offset', 'column', 'area', 'justifySelf', 'placeSelf'] as const)(
		'a subgrid that sets %s points at that key',
		(key) => {
			const issue = subgridPlacementIssue({ grid: { subgrid: true, [key]: 'x' } });
			expect(issue?.path).toEqual(['grid', key]);
			expect(issue?.message).toContain(`'subgrid' and '${key}'`);
		},
	);

	test('a conflicting key of a breakpoint points at the breakpoint', () => {
		const issue = subgridPlacementIssue({ grid: { subgrid: true, responsive: { md: { width: 'half' } } } });
		expect(issue?.path).toEqual(['grid', 'responsive', 'md', 'width']);
	});
});

describe('areaTemplateIssues reports issues with paths relative to the grid', () => {
	test('a grid with sound templates has no issue', () => {
		expect(areaTemplateIssues({ areas: ['a b', 'c c'] })).toEqual([]);
		expect(areaTemplateIssues(undefined)).toEqual([]);
	});

	test('a ragged template in the array form points at areas', () => {
		const issues = areaTemplateIssues({ areas: ['a b', 'c'] });

		expect(issues).toMatchObject([{ path: ['areas'], message: 'row 2 has 1 cell but row 1 has 2.' }]);
	});

	test('a ragged template of a breakpoint points at areas and the breakpoint', () => {
		const issues = areaTemplateIssues({ areas: { default: ['a b'], md: ['a b', 'c'] } });

		expect(issues).toMatchObject([{ path: ['areas', 'md'], message: 'row 2 has 1 cell but row 1 has 2.' }]);
	});

	test('a default template written as a record points at its own key', () => {
		const issues = areaTemplateIssues({ areas: { default: ['a b', 'a a'] } });

		expect(issues.map((issue) => issue.path)).toEqual([['areas', 'default']]);
		expect(issues[0]?.message).toMatch(/area 'a' is not rectangular/);
	});

	test('the array form of the default template points at areas, not at default', () => {
		const issues = areaTemplateIssues({ areas: ['a b', 'a a'] });

		expect(issues.map((issue) => issue.path)).toEqual([['areas']]);
	});
});

const claiming = (...areas: string[]) => areas.map((area) => ({ grid: { area } }));

describe('areaClaimIssues', () => {
	test('has nothing to report when every area is claimed and every claim is in the template', () => {
		expect(areaClaimIssues({ areas: ['a b'] }, claiming('a', 'b'))).toEqual([]);
	});

	test('reports a claim outside the template at the area key the author wrote, by item index', () => {
		const issues = areaClaimIssues({ areas: ['a b'] }, claiming('a', 'b', 'z'));
		expect(issues).toMatchObject([
			{
				path: [2, 'grid', 'area'],
				message: "claims area 'z', which is not in the grid areas (a, b).",
			},
		]);
	});

	test('reports a claim at the breakpoint where the template drops the area, then the area it leaves unclaimed', () => {
		const grid = { areas: { default: ['a', 'b'], md: ['a c'] } };
		expect(areaClaimIssues(grid, claiming('a', 'b'))).toMatchObject([
			{
				path: [1, 'grid', 'area'],
				message: "claims area 'b' at 'md', which is not in the grid areas (a, c).",
			},
			{ path: ['areas', 'md'], message: "area 'c' at 'md' is not claimed by any item." },
		]);
	});

	test('names the slot where an area claimed in a narrower slot carries into the template that drops it', () => {
		const grid = { areas: { default: ['a b'], lg: ['a'] } };
		const item = { grid: { area: 'b', responsive: { md: { hidden: false } } } };
		const [issue] = areaClaimIssues(grid, [...claiming('a'), item]);
		expect(issue?.path).toEqual([1, 'grid', 'area']);
		expect(issue?.message).toContain("area 'b' at 'lg'");
	});

	test('reports the area of a responsive claim at its own slot', () => {
		const grid = { areas: { default: ['a b'], md: ['a c'] } };
		const item = { grid: { area: 'a', responsive: { md: { area: 'b' } } } };
		const issue = areaClaimIssues(grid, [item, ...claiming('c')]).find(({ path }) => path[0] === 0);
		expect(issue?.path).toEqual([0, 'grid', 'responsive', 'md', 'area']);
	});

	test('points to responsive.default when it overrides the top-level area', () => {
		const item = { grid: { area: 'a', responsive: { default: { area: 'missing' } } } };
		expect(areaClaimIssues({ areas: ['a'] }, [item])).toMatchObject([
			{
				path: [0, 'grid', 'responsive', 'default', 'area'],
				message: "claims area 'missing', which is not in the grid areas (a).",
			},
			{ path: ['areas'], message: "area 'a' is not claimed by any item." },
		]);
	});

	test('a claim hidden at the breakpoint where it leaves the template is not reported', () => {
		const grid = { areas: { default: ['a b'], md: ['a'] } };
		const hidden = { grid: { area: 'b', responsive: { md: { hidden: true } } } };
		expect(areaClaimIssues(grid, [...claiming('a'), hidden])).toEqual([]);
	});

	test('reports an unclaimed area once, at the template that first draws it, by the authored key', () => {
		const grid = { areas: { default: ['a'], md: ['a b'], lg: ['a b'] } };
		const issues = areaClaimIssues(grid, claiming('a'));
		expect(issues).toMatchObject([
			{ path: ['areas', 'md'], message: "area 'b' at 'md' is not claimed by any item." },
		]);
	});

	test('the array form of the template is written at areas itself', () => {
		expect(areaClaimIssues({ areas: ['a b'] }, claiming('a'))).toMatchObject([
			{ path: ['areas'], message: "area 'b' is not claimed by any item." },
		]);
	});

	test('an area claimed only by an item hidden at that breakpoint still counts as claimed', () => {
		const grid = { areas: ['a b'] };
		const hidden = { grid: { area: 'b', responsive: { md: { hidden: true } } } };
		expect(areaClaimIssues(grid, [...claiming('a'), hidden])).toEqual([]);
	});

	test('the domain names its item and adds a note before the full stop', () => {
		const issues = areaClaimIssues({ areas: ['a b'] }, claiming('a'), {
			itemNoun: 'field',
			unclaimedNote: '; a form template applies to every step',
		});
		expect(issues[0]?.message).toBe("area 'b' is not claimed by any field; a form template applies to every step.");
	});

	test('has nothing to report for a grid that draws no areas', () => {
		expect(areaClaimIssues({ columns: 2 }, claiming('a'))).toEqual([]);
		expect(areaClaimIssues(undefined, [])).toEqual([]);
	});
});
