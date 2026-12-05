import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import {
	ArrayElementContract,
	FieldSetContract,
	InputElementContract,
	SelectElementContract,
} from '@/default-elements';
import { createArrayRowDefault } from '@/lib/field-scope';
import { logger } from '@/lib/logger';
import { collectStartValues, createFormRuntime } from '@/runtime';

const engine = createFormEngine({
	elements: [
		{ ...InputElementContract, render: () => null },
		{ ...SelectElementContract, render: () => null },
		{ ...ArrayElementContract, render: () => null },
		{ ...FieldSetContract, render: () => null },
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

describe('two config defaults that reach one field', () => {
	test("a field's own defaultValue beats its group's defaultValue key, whose other keys still apply", () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [
				{
					$type: 'fieldSet',
					name: 'billing',
					defaultValue: { plan: 'basic', seats: '3' },
					elements: [input('plan', { defaultValue: 'pro' }), input('seats')],
				},
			]),
		);

		expect(collectStartValues(engine, config)).toEqual({ billing: { plan: 'pro', seats: '3' } });
		expect(warn).toHaveBeenCalledOnce();
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/'billing\.plan': steps\.0\.elements\.0\.elements\.0\.defaultValue over steps\.0\.elements\.0\.defaultValue/,
		);
	});

	test('a dotted field name is as close as the field a group holds, and beats the group key', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [
				input('billing.plan', { defaultValue: 'pro' }),
				{ $type: 'fieldSet', name: 'billing', defaultValue: { plan: 'basic' }, elements: [input('seats')] },
			]),
		);

		expect(collectStartValues(engine, config)).toEqual({ billing: { plan: 'pro' } });
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/'billing\.plan': steps\.0\.elements\.0\.defaultValue over steps\.0\.elements\.1\.defaultValue/,
		);
	});

	test('one field name with a default in two steps starts from the first', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [input('plan', { defaultValue: 'first' })]),
			step('extra', [input('plan', { defaultValue: 'second' })]),
		);

		expect(collectStartValues(engine, config)).toEqual({ plan: 'first' });
		expect(warn).toHaveBeenCalledOnce();
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/'plan': steps\.0\.elements\.0\.defaultValue over steps\.1\.elements\.0\.defaultValue/,
		);
	});

	test("a row child's own defaultValue beats the list's initialValues key, in seeded and added rows", () => {
		const warn = vi.mocked(logger.warn);
		const list = {
			$type: 'arrayElements',
			name: 'plans',
			minItems: 2,
			initialValues: { plan: 'basic', note: 'n' },
			elements: [input('plan', { defaultValue: 'pro' }), input('note'), input('seats')],
		};
		const config = form(step('main', [list]));
		const row = { plan: 'pro', note: 'n', seats: '' };

		expect(collectStartValues(engine, config)).toEqual({ plans: [row, row] });
		expect(createArrayRowDefault(config.steps[0]!.elements[0]!, false)).toEqual(row);
		expect(warn.mock.calls.map((call) => call[0])).toEqual([
			"These fields have two config defaults, and the one closer to the field, or else the first in document order, is used: 'plans.plan': steps.0.elements.0.elements.0.defaultValue over steps.0.elements.0.initialValues.",
		]);
	});

	test("a row conflict the application's rows cover is not reported, and one in a row seeded past them is", () => {
		const warn = vi.mocked(logger.warn);
		const list = {
			$type: 'arrayElements',
			name: 'plans',
			minItems: 1,
			defaultValue: [{ plan: 'basic' }, { plan: 'basic' }],
			initialValues: { plan: 'basic' },
			elements: [input('plan', { defaultValue: 'pro' })],
		};

		expect(collectStartValues(engine, form(step('main', [list])), { plans: [{ plan: 'mine' }] })).toEqual({
			plans: [{ plan: 'mine' }],
		});
		expect(warn).not.toHaveBeenCalled();

		expect(
			collectStartValues(engine, form(step('main', [{ ...list, minItems: 2 }])), { plans: [{ plan: 'mine' }] }),
		).toEqual({
			plans: [{ plan: 'mine' }, { plan: 'pro' }],
		});
		expect(warn).toHaveBeenCalledOnce();
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/: 'plans\.plan': steps\.0\.elements\.0\.elements\.0\.defaultValue over steps\.0\.elements\.0\.initialValues\.$/,
		);
	});

	test("a scalar list's own rows lose to its child's defaultValue, which every row takes", () => {
		const warn = vi.mocked(logger.warn);
		const list = {
			$type: 'arrayElements',
			name: 'tags',
			defaultValue: ['x', 'z'],
			elements: [input('tag', { defaultValue: 'y' })],
		};

		expect(collectStartValues(engine, form(step('main', [list])))).toEqual({ tags: ['y', 'y'] });
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/'tags': steps\.0\.elements\.0\.elements\.0\.defaultValue over steps\.0\.elements\.0\.defaultValue/,
		);
	});

	test("in a row, a field's own defaultValue beats its group's defaultValue key, as outside a list", () => {
		const list = {
			$type: 'arrayElements',
			name: 'people',
			elements: [
				input('name'),
				{
					$type: 'fieldSet',
					name: 'address',
					defaultValue: { street: 's', city: 'c' },
					elements: [input('street', { defaultValue: 'x' }), input('city')],
				},
			],
		};
		const config = form(step('main', [list]));
		const row = { name: '', address: { street: 'x', city: 'c' } };

		expect(collectStartValues(engine, config)).toEqual({ people: [row] });
		expect(createArrayRowDefault(config.steps[0]!.elements[0]!, false)).toEqual(row);
	});

	test("a list's own rows lose a key to a row child's defaultValue, the closer default", () => {
		const warn = vi.mocked(logger.warn);
		const list = {
			$type: 'arrayElements',
			name: 'plans',
			defaultValue: [{ plan: 'basic', note: 'n' }],
			elements: [input('plan', { defaultValue: 'pro' }), input('note')],
		};

		expect(collectStartValues(engine, form(step('main', [list])))).toEqual({
			plans: [{ plan: 'pro', note: 'n' }],
		});
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/'plans\.plan': steps\.0\.elements\.0\.elements\.0\.defaultValue over steps\.0\.elements\.0\.defaultValue/,
		);
	});

	test('the application defaultValues beat every config default, and a conflict they cover is not reported', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(
			step('main', [input('plan', { defaultValue: 'first' })]),
			step('extra', [input('plan', { defaultValue: 'second' })]),
		);

		expect(collectStartValues(engine, config, { plan: 'app' })).toEqual({ plan: 'app' });
		expect(warn).not.toHaveBeenCalled();
	});

	test('an application record merged into a field still reports the conflict of the config defaults under it', () => {
		const warn = vi.mocked(logger.warn);
		const billing = { $type: 'fieldSet', name: 'billing', elements: [input('plan'), input('seats')] };
		const config = form(
			step('main', [{ ...billing, defaultValue: { plan: 'x' } }]),
			step('extra', [{ ...billing, defaultValue: { plan: 'y' } }]),
		);

		expect(collectStartValues(engine, config, { billing: { seats: '1' } })).toEqual({
			billing: { plan: 'x', seats: '1' },
		});
		expect(warn.mock.calls[0]?.[0]).toMatch(
			/'billing\.plan': steps\.0\.elements\.0\.defaultValue over steps\.1\.elements\.0\.defaultValue/,
		);
		warn.mockClear();

		expect(collectStartValues(engine, config, { billing: { plan: 'app' } })).toEqual({ billing: { plan: 'app' } });
		expect(warn).not.toHaveBeenCalled();
	});

	test('two defaults at one path combine key by key, the first winning where they differ', () => {
		const warn = vi.mocked(logger.warn);
		const billing = { $type: 'fieldSet', name: 'billing', elements: [input('plan'), input('seats')] };
		const config = form(
			step('main', [{ ...billing, defaultValue: { plan: 'x' } }]),
			step('extra', [{ ...billing, defaultValue: { seats: '1' } }]),
		);

		expect(collectStartValues(engine, config)).toEqual({ billing: { plan: 'x', seats: '1' } });
		expect(warn).not.toHaveBeenCalled();
	});

	test('a warning names the default that placed the value a closer one replaces, not the nearest group', () => {
		const warn = vi.mocked(logger.warn);
		const outer = {
			$type: 'fieldSet',
			name: 'outer',
			defaultValue: { inner: { a: 'o' } },
			elements: [
				{
					$type: 'fieldSet',
					name: 'inner',
					defaultValue: { b: 'i' },
					elements: [input('a', { defaultValue: 'f' }), input('b')],
				},
			],
		};

		expect(collectStartValues(engine, form(step('main', [outer])))).toEqual({
			outer: { inner: { a: 'f', b: 'i' } },
		});
		expect(warn.mock.calls.map((call) => call[0])).toEqual([
			"These fields have two config defaults, and the one closer to the field, or else the first in document order, is used: 'outer.inner.a': steps.0.elements.0.elements.0.elements.0.defaultValue over steps.0.elements.0.defaultValue.",
		]);
	});

	test('a row the application cuts is not reported for an outer default, though its row defaults still are', () => {
		const warn = vi.mocked(logger.warn);
		const group = {
			$type: 'fieldSet',
			name: 'g',
			defaultValue: { contacts: [{ name: 'r0' }, { name: 'r1' }] },
			elements: [
				{
					$type: 'arrayElements',
					name: 'contacts',
					minItems: 2,
					initialValues: { name: 'init' },
					elements: [input('name'), input('email')],
				},
			],
		};

		expect(collectStartValues(engine, form(step('main', [group])), { g: { contacts: [{ email: 'u' }] } })).toEqual({
			g: {
				contacts: [
					{ name: 'r0', email: 'u' },
					{ name: 'init', email: '' },
				],
			},
		});
		expect(warn).not.toHaveBeenCalled();
	});

	test('the default that wins is still checked, and dropped with a warning when its field refuses it', () => {
		const warn = vi.mocked(logger.warn);
		const config = form(step('main', [plan({ defaultValue: 'b' })]), step('extra', [plan({ defaultValue: 'a' })]));

		expect(collectStartValues(engine, config)).toEqual({});
		expect(warn).toHaveBeenCalledTimes(2);
		expect(warn.mock.calls[1]?.[0]).toMatch(/defaultValue or initialValues of these fields do not match.*'plan'/);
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
			'These fields have two config defaults, and the one closer to the field, or else the first in document order, is used',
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
