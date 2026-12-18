import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { standardSchema } from '@schema-engine/registry';
import { createLayoutTheme, ElementGridConfigSchema } from '@schema-engine/layout';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { defineRecipeSpec } from '@/recipes/define-recipe-spec';
import { ArrayElementContract, InputElementContract, MaskedInputElementContract } from '@/default-elements';
import { elementChildrenSchema } from '@/schemas/element-children';
import { defineInput, defineStatic } from '@/types';

const group = defineInput({
	childPaths: [{ keys: ['elements'], list: true }],
	$type: 'group',
	containerKind: 'object',
	schema: z.looseObject({
		$type: z.literal('group'),
		name: z.string(),
		elements: z.optional(elementChildrenSchema),
		grid: z.optional(ElementGridConfigSchema),
	}),
	metadata: { name: 'Group', category: 'input' },
	render: () => null,
});

/** An element whose schema fails without saying why. */
const silent = defineStatic({
	$type: 'silent',
	schema: standardSchema(() => ({ issues: [] })),
	metadata: { name: 'Silent', category: 'content' },
	render: () => null,
});

const card = defineFormRecipe(
	defineRecipeSpec({
		$type: 'card',
		kind: 'single-step',
		metadata: { name: 'Card' },
		slotSchemas: { shell: z.looseObject({}) },
		appearanceAxes: { shell: ['surface'] },
	}),
	{},
);

const elements = [
	...[InputElementContract, ArrayElementContract, MaskedInputElementContract].map((contract) => ({
		...contract,
		render: () => null,
	})),
	group,
	silent,
];

const engine = createFormEngine({ elements, recipes: [card] });
const withoutTracks = createFormEngine({
	elements,
	recipes: [card],
	layout: createLayoutTheme({ grid: { tracks: undefined } }),
});

const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });
const formOf = (items: unknown[], extra: Record<string, unknown> = {}) => ({
	id: 'f',
	steps: [{ id: 's', title: 'S', elements: items }],
	...extra,
});

/** What a host words an issue by: its path, code and params, without the English message. */
const codesOf = (config: unknown, on = engine) => {
	const result = on.safeValidateForm(config);
	return result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }));
};

const at = (...path: PropertyKey[]) => ['steps', 0, 'elements', ...path];

describe('every grid issue carries a code and its offending data', () => {
	test.each([
		[
			"named widths beside a raw column are 'forms/grid-width-and-column'",
			[input('a', { grid: { width: 'half', column: '1 / 3' } })],
			{ path: at(0, 'grid', 'column'), code: 'forms/grid-width-and-column', params: { keys: ['width'] } },
		],
		[
			"a width and offset past the tracks are 'forms/grid-width-overflow'",
			[input('a', { grid: { width: 'full', offset: 'half' } })],
			{
				path: at(0, 'grid', 'width'),
				code: 'forms/grid-width-overflow',
				params: { slot: 'default', tracks: 18, max: 12 },
			},
		],
		[
			"an area inside a container is 'forms/grid-area-in-container'",
			[{ $type: 'group', name: 'g', elements: [input('a', { grid: { area: 'x' } })] }],
			{ path: at(0, 'elements', 0, 'grid', 'area'), code: 'forms/grid-area-in-container', params: {} },
		],
		[
			"an area beside a raw row is 'forms/grid-area-and-placement'",
			[input('a', { grid: { area: 'a', row: 2 } })],
			{ path: at(0, 'grid', 'row'), code: 'forms/grid-area-and-placement', params: { keys: ['row'] } },
			{ grid: { areas: ['a'] } },
		],
		[
			"a subgrid array is 'forms/subgrid-array'",
			[{ $type: 'arrayElements', name: 'rows', grid: { subgrid: true }, elements: [input('a')] }],
			{ path: at(0, 'grid', 'subgrid'), code: 'forms/subgrid-array', params: {} },
		],
		[
			"a subgrid with no elements is 'forms/subgrid-no-elements'",
			[{ $type: 'group', name: 'g', grid: { subgrid: true } }],
			{ path: at(0, 'grid', 'subgrid'), code: 'forms/subgrid-no-elements', params: {} },
		],
	])('%s', (_name, items, expected, extra?: Record<string, unknown>) => {
		expect(codesOf(formOf(items, extra))).toEqual([expected]);
	});

	test("layout's own placement issues keep layout's code: 'layout/span-placement', 'layout/subgrid-placement'", () => {
		expect(
			codesOf(
				formOf([
					input('a', { grid: { span: 2, column: '1 / 3' } }),
					{ $type: 'group', name: 'g', grid: { subgrid: true, width: 'half' }, elements: [input('b')] },
				]),
			),
		).toEqual([
			{
				path: at(0, 'grid', 'column'),
				code: 'layout/span-placement',
				params: { key: 'column', slot: 'default' },
			},
			{
				path: at(1, 'grid', 'width'),
				code: 'layout/subgrid-placement',
				params: { key: 'width', slot: 'default' },
			},
		]);
	});

	test("a grid line of 0 is 'layout/grid-line-zero'", () => {
		expect(codesOf(formOf([input('a', { grid: { column: 0 } })]))).toEqual([
			{ path: at(0, 'grid', 'column'), code: 'layout/grid-line-zero', params: {} },
		]);
	});

	test("areas beside columns are 'forms/grid-areas-and-tracks', areas with no default 'forms/grid-areas-no-default'", () => {
		expect(codesOf(formOf([input('a', { grid: { area: 'a' } })], { grid: { areas: ['a'], columns: 2 } }))).toEqual([
			{ path: ['grid', 'areas'], code: 'forms/grid-areas-and-tracks', params: { keys: ['columns'] } },
		]);
		expect(codesOf(formOf([input('a', { grid: { area: 'a' } })], { grid: { areas: { md: ['a'] } } }))).toEqual([
			{ path: ['grid', 'areas'], code: 'forms/grid-areas-no-default', params: {} },
		]);
	});

	test("a template's own problems keep layout's code: 'layout/ragged-area-row', 'layout/area-not-rectangular'", () => {
		expect(codesOf(formOf([input('a')], { grid: { areas: ['a b', 'a'] } }))).toEqual([
			{
				path: ['grid', 'areas'],
				code: 'layout/ragged-area-row',
				params: { slot: 'default', row: 2, cells: 1, expected: 2 },
			},
		]);
		expect(codesOf(formOf([input('a', { grid: { area: 'a' } })], { grid: { areas: ['a b', 'b b'] } }))).toEqual([
			{ path: ['grid', 'areas'], code: 'layout/area-not-rectangular', params: { slot: 'default', area: 'b' } },
		]);
	});

	test("claims are 'layout/unknown-area' and 'layout/unclaimed-area', a claim with no areas 'forms/grid-area-without-areas'", () => {
		expect(
			codesOf(
				formOf([input('a', { grid: { area: 'a' } }), input('z', { grid: { area: 'z' } })], {
					grid: { areas: ['a b'] },
				}),
			),
		).toEqual([
			{
				path: at(1, 'grid', 'area'),
				code: 'layout/unknown-area',
				params: { slot: 'default', area: 'z', areas: ['a', 'b'] },
			},
			{ path: ['grid', 'areas'], code: 'layout/unclaimed-area', params: { slot: 'default', area: 'b' } },
		]);
		expect(codesOf(formOf([input('a', { grid: { area: 'a' } })]))).toEqual([
			{ path: at(0, 'grid', 'area'), code: 'forms/grid-area-without-areas', params: {} },
		]);
	});

	test("widths in a grid of columns are 'forms/grid-widths-and-tracks', a subgrid in a grid of areas 'forms/subgrid-in-areas'", () => {
		expect(codesOf(formOf([input('a', { grid: { width: 'half' } })], { grid: { columns: 3 } }))).toEqual([
			{ path: ['grid', 'columns'], code: 'forms/grid-widths-and-tracks', params: { keys: ['columns'] } },
		]);
		expect(
			codesOf(
				formOf(
					[
						input('a', { grid: { area: 'a' } }),
						{ $type: 'group', name: 'g', grid: { subgrid: true }, elements: [input('b')] },
					],
					{
						grid: { areas: ['a'] },
					},
				),
			),
		).toEqual([{ path: at(1, 'grid', 'subgrid'), code: 'forms/subgrid-in-areas', params: {} }]);
	});

	test("a span in a grid of 'auto' columns is 'layout/span-auto-columns', columns 'tracks' with none declared 'layout/undeclared-tracks'", () => {
		expect(codesOf(formOf([input('a', { grid: { span: 2 } })], { grid: { columns: 'auto' } }))).toEqual([
			{ path: at(0, 'grid', 'span'), code: 'layout/span-auto-columns', params: { slot: 'default' } },
		]);
		expect(codesOf(formOf([input('a')], { grid: { columns: 'tracks' } }), withoutTracks)).toEqual([
			{ path: ['grid', 'columns'], code: 'layout/undeclared-tracks', params: { slot: 'default' } },
		]);
	});
});

describe('every appearance and view issue carries a code and its offending data', () => {
	test("an appearance pick has layout's code", () => {
		expect(codesOf(formOf([input('a')], { appearance: { tone: 'brand' } }))).toEqual([
			{
				path: ['appearance', 'tone'],
				code: 'layout/unknown-axis',
				params: { axis: 'tone', declared: ['size', 'surface'] },
			},
		]);
	});

	test("a view slot's pick and an undeclared view key have layout's code", () => {
		expect(
			codesOf(
				formOf([input('a')], { view: { $type: 'card', shell: { appearance: { size: 'sm' } }, footer: {} } }),
			),
		).toEqual([
			{
				path: ['view', 'shell', 'appearance', 'size'],
				code: 'layout/unsupported-axis',
				params: { axis: 'size', supported: ['surface'] },
			},
			{
				path: ['view', 'footer'],
				code: 'layout/unknown-view-key',
				params: { recipe: 'card', key: 'footer', slots: ['shell'] },
			},
		]);
	});
});

describe("forms' own schema refinements carry a forms/ code", () => {
	test("style is 'forms/style-key' for a name that is not a custom property, 'forms/style-value' for a value that breaks out", () => {
		expect(codesOf(formOf([input('a', { style: { color: 'red', '--': 1, '--x': 'a;b' } })]))).toEqual([
			{ path: at(0, 'style', 'color'), code: 'forms/style-key', params: { key: 'color' } },
			{ path: at(0, 'style', '--'), code: 'forms/style-key', params: { key: '--' } },
			{ path: at(0, 'style', '--x'), code: 'forms/style-value', params: { key: '--x', value: 'a;b' } },
		]);
	});

	test("htmlAttributes that hold a reserved prop or a handler are 'forms/html-attributes' with the keys", () => {
		expect(codesOf(formOf([input('a', { htmlAttributes: { onClick: 'x', 'data-x': 'y' } })]))).toEqual([
			{ path: at(0, 'htmlAttributes'), code: 'forms/html-attributes', params: { keys: ['onClick'] } },
		]);
	});

	test("a mask pattern is 'forms/mask-pattern' with the reason, a definition 'forms/mask-definition'", () => {
		expect(
			codesOf(formOf([{ $type: 'masked-input', name: 'card', mask: '0{0}', definitions: { ab: '[a-z]' } }])),
		).toEqual([
			{
				path: at(0, 'mask'),
				code: 'forms/mask-pattern',
				params: { mask: '0{0}', reason: 'reserved-character', character: '{' },
			},
			{
				path: at(0, 'definitions', 'ab'),
				code: 'forms/mask-definition',
				params: { key: 'ab', reason: 'not-one-character' },
			},
		]);
	});

	test("an async rule's extraPayload naming its own key is 'forms/extra-payload-key', a bad pattern 'forms/invalid-pattern'", () => {
		expect(
			codesOf(
				formOf([
					input('a', {
						rules: [
							{ $type: 'async', url: '/check', extraPayload: { value: 1 } },
							{ $type: 'pattern', value: '(' },
						],
					}),
				]),
			),
		).toEqual([
			{
				path: at(0, 'rules', 0, 'extraPayload', 'value'),
				code: 'forms/extra-payload-key',
				params: { key: 'value' },
			},
			{ path: at(0, 'rules', 1, 'value'), code: 'forms/invalid-pattern', params: { pattern: '(' } },
		]);
	});

	test("a schema that fails without an issue is 'forms/schema-failed'", () => {
		expect(codesOf(formOf([{ $type: 'silent' }]))).toEqual([
			expect.objectContaining({ code: 'forms/schema-failed', params: {} }),
		]);
	});
});
