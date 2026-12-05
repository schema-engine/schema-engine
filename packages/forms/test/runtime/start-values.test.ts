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

const engine = createFormEngine({
	elements: [
		{ ...InputElementContract, render: () => null },
		{ ...SelectElementContract, render: () => null },
		{ ...ArrayElementContract, render: () => null },
		{ ...FieldSetContract, render: () => null },
		either,
	],
});

const options = [
	{ value: 'a', label: 'A' },
	{ value: 'b', label: 'B', disabled: true },
];
const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });
const plan = (extra: Record<string, unknown> = {}) => ({ $type: 'select', name: 'plan', options, ...extra });
const step = (id: string, elements: unknown[]) => ({ id, title: id, elements });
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
		const config = form(
			step('main', [
				input('billing.plan', { defaultValue: 'pro' }),
				{ $type: 'fieldSet', name: 'billing', defaultValue: { plan: 'basic' }, elements: [input('seats')] },
			]),
		);

		expect(checkStartValues(engine, config).values).toEqual({ billing: { plan: 'basic' } });
	});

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
	});

	test('the default that wins is still checked, and dropped when its field refuses it', () => {
		const config = form(step('main', [plan({ defaultValue: 'b' })]), step('extra', [plan({ defaultValue: 'a' })]));

		expect(checkStartValues(engine, config)).toMatchObject({
			values: {},
			dropped: [{ path: 'plan', origin: 'config', reason: 'mismatch' }],
			conflicts: [{ field: 'plan' }],
		});
	});

	test('the check lists a refused defaultValues entry and logs nothing', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(step('main', [plan({ defaultValue: 'a' })]));

		expect(checkStartValues(engine, config, { plan: 'b' })).toEqual({
			values: { plan: 'a' },
			dropped: [{ path: 'plan', origin: 'defaultValues', reason: 'mismatch', message: expect.any(String) }],
			conflicts: [],
		});
		expect(warn).not.toHaveBeenCalled();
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

	test('a refused row of a list of values keeps its place with no value, so the rows keep their indexes', () => {
		const tags = { $type: 'arrayElements', name: 'tags', elements: [plan()] };
		const config = form(step('main', [tags]));

		expect(collectStartValues(engine, config, { tags: ['a', 'b', 'a'] })).toEqual({ tags: ['a', undefined, 'a'] });
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { tags: ['a', 'b', 'a'] },
			host: { focus: vi.fn() },
		});
		expect(runtime.container.getValue('tags.2')).toBe('a');
	});
});
