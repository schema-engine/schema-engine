import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import {
	areaClaimIssues,
	areaTemplateIssues,
	checkAppearance,
	ElementGridConfigSchema,
	getDefaultLayoutTheme,
	gridSpanIssues,
	gridTracksIssues,
	spanPlacementIssue,
	subgridPlacementIssue,
	type LayoutIssue,
} from '@/index';
import { bindRecipe } from '@/recipes/bind-recipe';
import { defineProtocolRecipeSpec } from '@/recipes/define-recipe-spec';
import { resolveRecipeView } from '@/recipes/resolve-recipe-view';
import { ContentConfigSchema, ShellConfigSchema, sectionProtocol } from './recipes/section-protocol';

/** What a host words an issue by: its path, code and params, without the English message. */
const coded = (issues: ReadonlyArray<LayoutIssue | undefined>) =>
	issues.map((issue) => issue && { path: issue.path, code: issue.code, params: issue.params });

const { axes } = getDefaultLayoutTheme();

const hero = bindRecipe(
	defineProtocolRecipeSpec(sectionProtocol, {
		$type: 'hero',
		kind: 'section',
		metadata: { name: 'Hero' },
		slotSchemas: { shell: ShellConfigSchema, content: ContentConfigSchema },
		appearanceAxes: { shell: ['surface'] },
	}),
	null,
);

/** The issues of the recipe's view schema for `value`. */
const validate = (value: unknown) => {
	const result = hero.schema['~standard'].validate(value);
	if (result instanceof Promise) throw new TypeError('expected a synchronous result');
	return (result.issues ?? []) as LayoutIssue[];
};

describe('every issue layout finds carries a code and its offending data', () => {
	test("a subgrid that also sets a placement is 'layout/subgrid-placement' with the key and slot", () => {
		expect(
			coded([subgridPlacementIssue({ grid: { subgrid: true, responsive: { md: { width: 'half' } } } })]),
		).toEqual([
			{
				path: ['grid', 'responsive', 'md', 'width'],
				code: 'layout/subgrid-placement',
				params: { key: 'width', slot: 'md' },
			},
		]);
	});

	test("a span beside another placement is 'layout/span-placement' with the key and slot", () => {
		expect(coded([spanPlacementIssue({ grid: { span: 2, column: '1 / 3' } })])).toEqual([
			{ path: ['grid', 'column'], code: 'layout/span-placement', params: { key: 'column', slot: 'default' } },
		]);
	});

	test("a span in a grid of 'auto' columns is 'layout/span-auto-columns' with the slot", () => {
		expect(coded(gridSpanIssues({ columns: 'auto' }, [{ grid: { span: 2 } }]))).toEqual([
			{ path: [0, 'grid', 'span'], code: 'layout/span-auto-columns', params: { slot: 'default' } },
		]);
	});

	test("columns 'tracks' under a theme without tracks is 'layout/undeclared-tracks' with the slot", () => {
		expect(coded(gridTracksIssues({ responsive: { md: { columns: 'tracks' } } }, {}))).toEqual([
			{ path: ['responsive', 'md', 'columns'], code: 'layout/undeclared-tracks', params: { slot: 'md' } },
		]);
	});

	test("rows of unequal length are 'layout/ragged-area-row' with the row, its cells and the width of row 1", () => {
		expect(coded(areaTemplateIssues({ areas: ['a b', 'c'] }))).toEqual([
			{
				path: ['areas'],
				code: 'layout/ragged-area-row',
				params: { slot: 'default', row: 2, cells: 1, expected: 2 },
			},
		]);
	});

	test("an area that is not a rectangle is 'layout/area-not-rectangular' with the area", () => {
		expect(coded(areaTemplateIssues({ areas: { default: ['a b', 'b b'] } }))).toEqual([
			{ path: ['areas', 'default'], code: 'layout/area-not-rectangular', params: { slot: 'default', area: 'b' } },
		]);
	});

	test("a claim of an area the template does not draw is 'layout/unknown-area', an area nobody claims 'layout/unclaimed-area'", () => {
		expect(coded(areaClaimIssues({ areas: ['a b'] }, [{ grid: { area: 'a' } }, { grid: { area: 'z' } }]))).toEqual([
			{
				path: [1, 'grid', 'area'],
				code: 'layout/unknown-area',
				params: { slot: 'default', area: 'z', areas: ['a', 'b'] },
			},
			{ path: ['areas'], code: 'layout/unclaimed-area', params: { slot: 'default', area: 'b' } },
		]);
	});

	test("each appearance problem has its code: 'layout/appearance-not-object', 'layout/unknown-axis', 'layout/unsupported-axis', 'layout/axis-value'", () => {
		const subject = 'The root';
		expect(coded(checkAppearance('compact', { axes, subject }).issues)).toEqual([
			{ path: ['appearance'], code: 'layout/appearance-not-object', params: {} },
		]);
		expect(
			coded(
				checkAppearance({ tone: 'brand', size: 'huge', surface: 3 }, { axes, subject, supported: ['surface'] })
					.issues,
			),
		).toEqual([
			{
				path: ['appearance', 'tone'],
				code: 'layout/unknown-axis',
				params: { axis: 'tone', declared: Object.keys(axes) },
			},
			{
				path: ['appearance', 'size'],
				code: 'layout/unsupported-axis',
				params: { axis: 'size', supported: ['surface'] },
			},
			{
				path: ['appearance', 'surface'],
				code: 'layout/axis-value',
				params: { axis: 'surface', value: 3, values: axes.surface },
			},
		]);
	});

	test("a view key the recipe does not declare is 'layout/unknown-view-key' with the recipe, key and slots", () => {
		const resolved = resolveRecipeView(hero, { $type: 'hero', footer: {} }, { axes, inherited: {} });
		const issues = [...resolved.issues, ...(resolved.schemaIssues ?? [])] as LayoutIssue[];
		expect(coded(issues)).toEqual([
			{
				path: ['footer'],
				code: 'layout/unknown-view-key',
				params: { recipe: 'hero', key: 'footer', slots: ['shell', 'content'] },
			},
		]);
	});

	test("a view that is not an object is 'layout/view-not-object', one of another $type 'layout/view-type'", () => {
		expect(coded(validate('hero'))).toEqual([{ path: [], code: 'layout/view-not-object', params: {} }]);
		expect(coded(validate({ $type: 'banner' }))).toEqual([
			{ path: ['$type'], code: 'layout/view-type', params: { expected: 'hero' } },
		]);
	});

	test("a grid line number of 0 is a custom issue with the 'layout/grid-line-zero' code in its params", () => {
		const result = z.safeParse(ElementGridConfigSchema, { column: 0 });
		expect(
			result.success
				? []
				: result.error.issues.map((issue) => ({
						code: issue.code,
						params: issue.code === 'custom' ? issue.params : undefined,
					})),
		).toEqual([{ code: 'custom', params: { code: 'layout/grid-line-zero' } }]);
	});
});
