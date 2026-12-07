import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import {
	ArrayElementContract,
	FieldSetContract,
	InputElementContract,
	SelectElementContract,
} from '@/default-elements';
import { createArrayRowDefault } from '@/lib/field-scope';
import { logger } from '@/lib/logger';
import { getValueAtPath } from '@/lib/path-values';
import { checkStartValues, collectStartValues, createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';

/** A leaf whose value schema is a union, whose issues a Standard Schema may report at the union rather than a branch. */
const either = defineInput({
	$type: 'either',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('either') }),
	metadata: { name: 'Either', category: 'input' },
	value: () => z.union([z.string(), z.number()]),
	render: () => null,
});

/** A leaf whose value schema is asynchronous, so a default cannot be checked. */
const later = defineInput({
	$type: 'later',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('later') }),
	metadata: { name: 'Later', category: 'input' },
	value: () => ({
		'~standard': { version: 1 as const, vendor: 'test', validate: async (value: unknown) => ({ value }) },
	}),
	render: () => null,
});

const engine = createFormEngine({
	elements: [
		{ ...InputElementContract, render: () => null },
		{ ...SelectElementContract, render: () => null },
		{ ...ArrayElementContract, render: () => null },
		{ ...FieldSetContract, render: () => null },
		either,
		later,
	],
});

const options = [
	{ value: 'a', label: 'A' },
	{ value: 'b', label: 'B', disabled: true },
];
const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });
const plan = (extra: Record<string, unknown> = {}) => ({ $type: 'select', name: 'plan', options, ...extra });
const step = (id: string, elements: unknown[]) => ({ id, title: id, elements });
/** A list of records of a `plan` and a `note`. */
const plansList = (extra: Record<string, unknown> = {}) => ({
	$type: 'arrayElements',
	name: 'plans',
	elements: [input('plan'), input('note')],
	...extra,
});
const quietWarn = () => vi.spyOn(logger, 'warn').mockImplementation(() => logger);
/** A validated form, without the warning `validateForm` gives a multi-step form that names no wizard recipe. */
function form(...steps: ReturnType<typeof step>[]) {
	const warn = vi.mocked(logger.warn);
	const config = engine.validateForm({ id: 'signup', steps });
	warn.mockClear();
	return config;
}

beforeEach(() => {
	quietWarn();
});
afterEach(() => vi.restoreAllMocks());

describe('the priority of config defaults', () => {
	test("a group's defaultValue beats a field's own for the keys it gives, and the field's own fills the rest", () => {
		const config = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'billing',
					defaultValue: { plan: 'basic' },
					elements: [input('plan', { defaultValue: 'pro' }), input('seats', { defaultValue: '3' })],
				},
			]),
		);

		expect(checkStartValues(engine, config)).toEqual({
			values: { billing: { plan: 'basic', seats: '3' } },
			dropped: [],
			conflicts: [],
		});
	});

	test('a group beats a field with a dotted name inside it, whichever comes first', () => {
		const field = input('billing.plan', { defaultValue: 'pro' });
		const group = {
			$type: 'fieldSet',
			name: 'billing',
			defaultValue: { plan: 'basic' },
			elements: [input('seats')],
		};

		expect(checkStartValues(engine, form(step('main', [field, group]))).values).toEqual({
			billing: { plan: 'basic' },
		});
		expect(checkStartValues(engine, form(step('main', [group, field]))).values).toEqual({
			billing: { plan: 'basic' },
		});
	});

	test("the rows an outer default gives a list set its row count over the list's own rows and an inner group's", () => {
		const own = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'billing',
					defaultValue: { plans: [{ plan: 'g' }] },
					elements: [plansList({ defaultValue: [{ plan: 'a', note: 'n' }, { plan: 'b' }] })],
				},
			]),
		);
		const inner = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'billing',
					defaultValue: { card: { plans: [{ plan: 'g' }] } },
					elements: [
						{
							$type: 'fieldSet',
							name: 'card',
							defaultValue: { plans: [{ plan: 'a', note: 'n' }, { plan: 'b' }] },
							elements: [plansList()],
						},
					],
				},
			]),
		);

		expect(checkStartValues(engine, own).values).toEqual({ billing: { plans: [{ plan: 'g', note: 'n' }] } });
		expect(checkStartValues(engine, inner).values).toEqual({
			billing: { card: { plans: [{ plan: 'g', note: 'n' }] } },
		});
	});

	test('the rows an outer default gives a list reach it through a group with a default of its own', () => {
		const config = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'profile',
					defaultValue: { card: { contacts: [{ email: 'a' }, { note: 'b' }] } },
					elements: [
						{
							$type: 'fieldSet',
							name: 'card',
							defaultValue: { title: 't' },
							elements: [
								input('title'),
								{
									$type: 'arrayElements',
									name: 'contacts',
									elements: [input('email', { defaultValue: 'x' }), input('note')],
								},
							],
						},
					],
				},
			]),
		);

		expect(checkStartValues(engine, config).values).toEqual({
			profile: { card: { title: 't', contacts: [{ email: 'a' }, { email: 'x', note: 'b' }] } },
		});
	});

	test("in a row, the list's own row beats a group's default inside it, wherever the row count comes from", () => {
		const items = {
			$type: 'arrayElements',
			name: 'items',
			defaultValue: [{ g: { sub: [{ v: 'o' }] } }],
			elements: [
				input('n'),
				{
					$type: 'fieldSet',
					name: 'g',
					defaultValue: { sub: [{ v: 'g0' }, { v: 'g1' }] },
					elements: [{ $type: 'arrayElements', name: 'sub', elements: [input('v'), input('w')] }],
				},
			],
		};
		const config = form(step('main', [items]));
		const given = checkStartValues(engine, config, { items: [{ n: 'x' }] }).values;

		expect(getValueAtPath(checkStartValues(engine, config).values, 'items.0.g.sub')).toEqual([{ v: 'o' }]);
		expect(getValueAtPath(given, 'items.0.g.sub')).toEqual([{ v: 'o' }]);
	});

	test('an outer default cuts the rows of the lists in each row of an inner default', () => {
		const config = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'billing',
					defaultValue: { card: { plans: [{ tags: ['x'] }] } },
					elements: [
						{
							$type: 'fieldSet',
							name: 'card',
							defaultValue: { plans: [{ tags: ['a', 'b'] }] },
							elements: [
								{
									$type: 'arrayElements',
									name: 'plans',
									elements: [
										input('note'),
										{ $type: 'arrayElements', name: 'tags', elements: [input('tag')] },
									],
								},
							],
						},
					],
				},
			]),
		);

		expect(checkStartValues(engine, config).values).toEqual({ billing: { card: { plans: [{ tags: ['x'] }] } } });
	});

	test('a list in a seeded row starts with no rows', () => {
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			minItems: 1,
			elements: [
				input('name'),
				{ $type: 'arrayElements', name: 'phones', elements: [input('num'), input('ext')] },
			],
		};

		expect(checkStartValues(engine, form(step('main', [contacts]))).values).toEqual({
			contacts: [{ name: '', phones: [] }],
		});
	});

	test("a container's defaultValue of null is none, so its fields' own defaults apply", () => {
		const group = {
			$type: 'fieldSet',
			name: 'g',
			defaultValue: null,
			elements: [input('a', { defaultValue: 'x' })],
		};
		const list = {
			$type: 'arrayElements',
			name: 'items',
			minItems: 1,
			defaultValue: null,
			elements: [input('a', { defaultValue: 'x' }), input('b')],
		};

		expect(checkStartValues(engine, form(step('main', [group, list])))).toEqual({
			values: { g: { a: 'x' }, items: [{ a: 'x', b: '' }] },
			dropped: [],
			conflicts: [],
		});
	});

	test("a container's defaultValue its field refuses is dropped as if absent, and the defaults inside it still apply", () => {
		const group = {
			$type: 'fieldSet',
			name: 'group',
			defaultValue: 'x',
			elements: [input('child', { defaultValue: 'pro' })],
		};
		const list = {
			$type: 'arrayElements',
			name: 'items',
			defaultValue: 'oops',
			elements: [input('a', { defaultValue: 'x' }), input('b')],
		};

		expect(checkStartValues(engine, form(step('main', [group, list])))).toEqual({
			values: { group: { child: 'pro' }, items: [{ a: 'x', b: '' }] },
			dropped: [
				{ path: 'group', origin: 'config', reason: 'mismatch', message: expect.any(String) },
				{ path: 'items', origin: 'config', reason: 'mismatch', message: expect.any(String) },
			],
			conflicts: [],
		});
	});

	test("a group's key its field refuses is dropped as if absent, and the field's own defaultValue applies", () => {
		const config = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'billing',
					defaultValue: { plan: 'b', seats: '2' },
					elements: [plan({ defaultValue: 'a' }), input('seats')],
				},
			]),
		);

		expect(checkStartValues(engine, config)).toMatchObject({
			values: { billing: { plan: 'a', seats: '2' } },
			dropped: [{ path: 'billing.plan', origin: 'config', reason: 'mismatch' }],
		});
	});

	test('a child defaultValue refused in every seeded row is listed per row and warned about once, at its template path', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [plansList({ minItems: 3, elements: [plan({ defaultValue: 'b' }), input('note')] })]),
		);

		expect(checkStartValues(engine, config).dropped.map(({ path }) => path)).toEqual([
			'plans.0.plan',
			'plans.1.plan',
			'plans.2.plan',
		]);
		collectStartValues(engine, config);
		expect(warn).toHaveBeenCalledOnce();
		expect(warn.mock.calls[0]?.[0]).toMatch(/are dropped: 'plans\.plan': [^']*\.$/);
	});

	test.each([
		[
			'no defaultValues',
			undefined,
			[
				{ plan: 'a', note: 'ok' },
				{ plan: 'a', note: 'ok' },
			],
			['plans.0.plan', 'plans.1.plan'],
		],
		[
			'an empty list',
			{ plans: [] },
			[
				{ plan: 'a', note: 'ok' },
				{ plan: 'a', note: 'ok' },
			],
			['plans.0.plan', 'plans.1.plan'],
		],
		[
			'fewer rows than minItems',
			{ plans: [{ plan: 'a', note: 'x' }] },
			[
				{ plan: 'a', note: 'x' },
				{ plan: 'a', note: 'ok' },
			],
			['plans.1.plan'],
		],
	])(
		"a key of a list's initialValues its field refuses gives way to the field's own defaultValue in every seeded row, with %s",
		(_, defaults, rows, droppedPaths) => {
			const config = form(
				step('main', [
					plansList({
						minItems: 2,
						initialValues: { plan: 'b', note: 'ok' },
						elements: [plan({ defaultValue: 'a' }), input('note')],
					}),
				]),
			);
			const check = checkStartValues(engine, config, defaults);

			expect(check.values).toEqual({ plans: rows });
			expect(check.dropped.map(({ path }) => path)).toEqual(droppedPaths);
		},
	);

	test("a list's initialValues beat a row child's own defaultValue, in seeded and added rows", () => {
		const list = {
			$type: 'arrayElements',
			name: 'plans',
			minItems: 2,
			initialValues: { plan: 'basic' },
			elements: [input('plan', { defaultValue: 'pro' }), input('note', { defaultValue: 'n' }), input('seats')],
		};
		const config = form(step('main', [list]));
		const row = { plan: 'basic', note: 'n', seats: '' };

		expect(checkStartValues(engine, config)).toEqual({ values: { plans: [row, row] }, dropped: [], conflicts: [] });
		expect(createArrayRowDefault(config.steps[0]!.elements[0]!, false)).toEqual(row);
	});

	test("a list's own rows beat a row child's defaultValue, which fills the keys a row leaves out", () => {
		const list = {
			$type: 'arrayElements',
			name: 'plans',
			defaultValue: [{ plan: 'basic' }, { plan: 'free', note: 'm' }],
			elements: [input('plan', { defaultValue: 'pro' }), input('note', { defaultValue: 'n' })],
		};

		expect(checkStartValues(engine, form(step('main', [list]))).values).toEqual({
			plans: [
				{ plan: 'basic', note: 'n' },
				{ plan: 'free', note: 'm' },
			],
		});
	});

	test("a list of values keeps its own rows over its child's defaultValue", () => {
		const list = {
			$type: 'arrayElements',
			name: 'tags',
			defaultValue: ['x', 'z'],
			elements: [input('tag', { defaultValue: 'y' })],
		};

		expect(checkStartValues(engine, form(step('main', [list]))).values).toEqual({ tags: ['x', 'z'] });
	});

	test("in a row, a group's defaultValue beats a field's own, as outside a list", () => {
		const list = {
			$type: 'arrayElements',
			name: 'people',
			elements: [
				input('name'),
				{
					$type: 'fieldSet',
					name: 'address',
					defaultValue: { street: 's' },
					elements: [input('street', { defaultValue: 'x' }), input('city', { defaultValue: 'c' })],
				},
			],
		};
		const config = form(step('main', [list]));
		const row = { name: '', address: { street: 's', city: 'c' } };

		expect(checkStartValues(engine, config).values).toEqual({ people: [row] });
		expect(createArrayRowDefault(config.steps[0]!.elements[0]!, false)).toEqual(row);
	});

	test('one field name with a default in two steps starts from the first, and the conflict names both config keys', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [input('plan', { defaultValue: 'first' })]),
			step('extra', [input('plan', { defaultValue: 'second' })]),
		);

		expect(checkStartValues(engine, config)).toEqual({
			values: { plan: 'first' },
			dropped: [],
			conflicts: [
				{ field: 'plan', kept: 'steps.0.elements.0.defaultValue', dropped: 'steps.1.elements.0.defaultValue' },
			],
		});
		expect(warn).not.toHaveBeenCalled();

		collectStartValues(engine, config);
		expect(warn.mock.calls.map((call) => call[0])).toEqual([
			"These fields have two config defaults at the same level, and the first in document order is used: 'plan': steps.0.elements.0.defaultValue over steps.1.elements.0.defaultValue.",
		]);
	});

	test('two defaults at one path that agree are no conflict', () => {
		const config = form(
			step('main', [input('plan', { defaultValue: 'x' })]),
			step('extra', [input('plan', { defaultValue: 'x' })]),
		);

		expect(checkStartValues(engine, config)).toEqual({ values: { plan: 'x' }, dropped: [], conflicts: [] });
	});

	test("a conflict between two lists' initialValues names their initialValues keys", () => {
		const config = form(
			step('main', [plansList({ minItems: 1, initialValues: { plan: 'p' } })]),
			step('extra', [plansList({ minItems: 1, initialValues: { plan: 'q' } })]),
		);

		expect(checkStartValues(engine, config).conflicts).toEqual([
			{
				field: 'plans.plan',
				kept: 'steps.0.elements.0.initialValues',
				dropped: 'steps.1.elements.0.initialValues',
			},
		]);
	});

	test('two defaults at one path combine key by key, and a conflict names the key they differ at', () => {
		const billing = { $type: 'fieldSet', name: 'billing', elements: [input('plan'), input('seats')] };
		const first = form(
			step('main', [{ ...billing, defaultValue: { plan: 'x' } }]),
			step('extra', [{ ...billing, defaultValue: { seats: '1' } }]),
		);
		const clash = form(
			step('main', [{ ...billing, defaultValue: { plan: 'x' } }]),
			step('extra', [{ ...billing, defaultValue: { plan: 'y' } }]),
		);

		expect(checkStartValues(engine, first)).toEqual({
			values: { billing: { plan: 'x', seats: '1' } },
			dropped: [],
			conflicts: [],
		});
		expect(checkStartValues(engine, clash).conflicts).toEqual([
			{
				field: 'billing.plan',
				kept: 'steps.0.elements.0.defaultValue',
				dropped: 'steps.1.elements.0.defaultValue',
			},
		]);
	});

	test('the application defaultValues beat every config default, and a conflict they decide is not listed', () => {
		const billing = { $type: 'fieldSet', name: 'billing', elements: [input('plan'), input('seats')] };
		const config = form(
			step('main', [{ ...billing, defaultValue: { plan: 'x' } }]),
			step('extra', [{ ...billing, defaultValue: { plan: 'y' } }]),
		);

		expect(checkStartValues(engine, config, { billing: { plan: 'app' } })).toEqual({
			values: { billing: { plan: 'app' } },
			dropped: [],
			conflicts: [],
		});
		expect(checkStartValues(engine, config, { billing: { seats: '1' } })).toMatchObject({
			values: { billing: { plan: 'x', seats: '1' } },
			conflicts: [{ field: 'billing.plan' }],
		});
	});

	test('a conflict in a row past the rows the application gives is not listed, since that row is rebuilt', () => {
		const plans = { $type: 'arrayElements', name: 'plans', minItems: 2, elements: [input('plan'), input('note')] };
		const config = form(
			step('main', [{ ...plans, defaultValue: [{ plan: 'a' }, { plan: 'b' }] }]),
			step('extra', [{ ...plans, defaultValue: [{ plan: 'c' }, { plan: 'd' }] }]),
		);

		expect(checkStartValues(engine, config).conflicts.map(({ field }) => field)).toEqual(['plans.plan']);
		expect(checkStartValues(engine, config, { plans: [{ plan: 'mine' }] })).toEqual({
			values: { plans: [{ plan: 'mine' }, { plan: '', note: '' }] },
			dropped: [],
			conflicts: [],
		});

		const billing = { $type: 'fieldSet', name: 'billing', elements: [plansList()] };
		const fromGroup = form(
			step('main', [{ ...billing, defaultValue: { plans: [{ plan: 'x' }, { plan: 'p' }] } }]),
			step('extra', [{ ...billing, defaultValue: { plans: [{ plan: 'x' }, { plan: 'q' }] } }]),
		);
		expect(checkStartValues(engine, fromGroup).conflicts.map(({ field }) => field)).toEqual(['billing.plans.plan']);
		expect(checkStartValues(engine, fromGroup, { billing: { plans: [{ plan: 'mine' }] } }).conflicts).toEqual([]);
	});

	test('the first of two defaults at one level is still checked, and when its field refuses it the second applies', () => {
		const config = form(step('main', [plan({ defaultValue: 'b' })]), step('extra', [plan({ defaultValue: 'a' })]));

		expect(checkStartValues(engine, config)).toEqual({
			values: { plan: 'a' },
			dropped: [{ path: 'plan', origin: 'config', reason: 'mismatch', message: expect.any(String) }],
			conflicts: [],
		});
	});

	test('the check lists a refused defaultValues entry and a default it cannot check, and logs nothing', () => {
		const warn = vi.mocked(logger.warn);
		const error = vi.spyOn(logger, 'error');
		const config = form(
			step('main', [plan({ defaultValue: 'a' }), { $type: 'later', name: 'slow', defaultValue: 'x' }]),
		);

		expect(checkStartValues(engine, config, { plan: 'b' })).toEqual({
			values: { plan: 'a' },
			dropped: [
				{ path: 'plan', origin: 'defaultValues', reason: 'mismatch', message: expect.any(String) },
				{ path: 'slow', origin: 'config', reason: 'unchecked', message: expect.any(String) },
			],
			conflicts: [],
		});
		expect(warn).not.toHaveBeenCalled();
		expect(error).not.toHaveBeenCalled();
	});
});

describe('the warnings about one config and defaults object', () => {
	test('are given once, when a renderer and then its runtime compute the start values', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [plan({ defaultValue: 'b' }), input('note', { defaultValue: 'x' })]),
			step('extra', [input('note', { defaultValue: 'y' })]),
		);
		const defaults = { other: 1 };
		const start = (given?: Record<string, unknown>) =>
			createFormRuntime({ engine, config, defaults: given, host: { focus: vi.fn() } });

		const messages = () => warn.mock.calls.map((call) => call[0].split(':')[0]);
		const once = [
			'These fields have two config defaults at the same level, and the first in document order is used',
			'The defaultValue or initialValues of these fields do not match what the form declares and are dropped',
		];

		collectStartValues(engine, config);
		start();
		expect(messages()).toEqual(once);

		collectStartValues(engine, config, defaults);
		start(defaults);
		expect(messages()).toEqual([...once, ...once]);

		start({ ...defaults });
		expect(messages()).toEqual([...once, ...once, ...once]);
	});
});

describe('config defaults the fields declare', () => {
	test('start the form as given, without a warning', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [
				plan({ defaultValue: 'a' }),
				plan({ name: 'empty', defaultValue: '' }),
				{ $type: 'arrayElements', name: 'tags', defaultValue: ['a'], elements: [plan()] },
				{
					$type: 'arrayElements',
					name: 'none',
					minItems: 1,
					defaultValue: [],
					elements: [plan({ defaultValue: 'a' })],
				},
				{
					$type: 'arrayElements',
					name: 'plans',
					minItems: 2,
					initialValues: { note: 'n' },
					defaultValue: [{ plan: 'a' }],
					elements: [plan({ defaultValue: 'a' }), input('note')],
				},
				{ $type: 'fieldSet', name: 'billing', elements: [plan({ defaultValue: 'a' })] },
			]),
		);

		expect(collectStartValues(engine, config)).toEqual({
			plan: 'a',
			empty: '',
			tags: ['a'],
			none: ['a'],
			plans: [{ plan: 'a' }, { plan: 'a', note: 'n' }],
			billing: { plan: 'a' },
		});
		expect(warn).not.toHaveBeenCalled();
	});
});

describe('one mismatched cell in a row of a list', () => {
	const constraints = {
		$type: 'arrayElements',
		name: 'constraints',
		elements: [input('field'), input('value'), { $type: 'either', name: 'limit' }],
	};

	test('a defaultValues cell drops only that cell, and the warning names its path', () => {
		const warn = vi.mocked(logger.warn);
		const start = collectStartValues(engine, form(step('main', [constraints])), {
			constraints: [
				{ field: 'a', value: 'x', limit: 1 },
				{ field: 'b', value: true, limit: 2 },
			],
		});

		expect(start).toEqual({
			constraints: [
				{ field: 'a', value: 'x', limit: 1 },
				{ field: 'b', limit: 2 },
			],
		});
		expect(warn).toHaveBeenCalledOnce();
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/defaultValues of these fields do not match .*: 'constraints\.1\.value': /,
		);
	});

	test('a cell a union value schema refuses drops only that cell', () => {
		const start = collectStartValues(engine, form(step('main', [constraints])), {
			constraints: [{ field: 'a', value: 'x', limit: true }],
		});

		expect(start).toEqual({ constraints: [{ field: 'a', value: 'x' }] });
	});

	test("a cell of a list's own defaultValue drops only that cell", () => {
		const list = {
			...constraints,
			defaultValue: [
				{ field: 'a', value: 'x' },
				{ field: 'b', value: true },
			],
		};

		expect(collectStartValues(engine, form(step('main', [list])))).toEqual({
			constraints: [{ field: 'a', value: 'x' }, { field: 'b' }],
		});
	});

	test('a refused row of a list of records keeps its place with an empty record', () => {
		const config = form(step('main', [plansList()]));

		expect(collectStartValues(engine, config, { plans: [{ plan: 'a' }, 'oops', { plan: 'c' }] })).toEqual({
			plans: [{ plan: 'a' }, {}, { plan: 'c' }],
		});
	});

	test('a refused row of a list of lists keeps its place with an empty list', () => {
		const matrix = {
			$type: 'arrayElements',
			name: 'matrix',
			elements: [{ $type: 'arrayElements', name: 'row', elements: [plan({ name: 'cell' })] }],
		};
		const config = form(step('main', [matrix]));

		expect(collectStartValues(engine, config, { matrix: ['nope', ['a', 'b']] })).toEqual({
			matrix: [[], ['a', '']],
		});
	});

	test("a refused row of a list of values keeps its place with '', so the rows keep their indexes", () => {
		const tags = { $type: 'arrayElements', name: 'tags', elements: [plan()] };
		const config = form(step('main', [tags]));

		expect(collectStartValues(engine, config, { tags: ['a', 'b', 'a'] })).toEqual({ tags: ['a', '', 'a'] });
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { tags: ['a', 'b', 'a'] },
			host: { focus: vi.fn() },
		});
		expect(runtime.container.getValue('tags.2')).toBe('a');
	});
});
