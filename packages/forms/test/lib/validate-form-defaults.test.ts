import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { ArrayElementContract, FieldSetContract, SelectElementContract } from '@/default-elements';
import { FormValidationError } from '@/lib/validate-form';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';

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
		{ ...SelectElementContract, render: () => null },
		{ ...ArrayElementContract, render: () => null },
		{ ...FieldSetContract, render: () => null },
		later,
	],
});

const options = [
	{ value: 'a', label: 'A' },
	{ value: 'b', label: 'B', disabled: true },
];
const plan = (extra: Record<string, unknown> = {}) => ({ $type: 'select', name: 'plan', options, ...extra });
const form = (...elements: unknown[]) => ({ id: 'signup', steps: [{ id: 'main', title: 'Main', elements }] });
const issuesOf = (config: unknown) => {
	const result = engine.safeValidateForm(config);
	return result.success ? [] : result.issues;
};

describe('a config default its field does not declare is a form issue at its config path', () => {
	test.each([
		['a disabled option', 'b'],
		['no option', 'c'],
	])('a select defaultValue naming %s', (_label, defaultValue) => {
		const config = form(plan({ name: 'first' }), plan({ name: 'second' }), plan({ defaultValue }));

		expect(issuesOf(config)).toEqual([
			{
				path: ['steps', 0, 'elements', 2, 'defaultValue'],
				message: expect.stringMatching(/^The default does not match what this field declares: /),
			},
		]);
		expect(() => engine.validateForm(config)).toThrow(FormValidationError);
	});

	test('the defaultValue of a list child, which every added row starts from', () => {
		const list = { $type: 'arrayElements', name: 'plans', elements: [plan({ defaultValue: 'b' })] };

		expect(issuesOf(form(list)).map((issue) => issue.path)).toEqual([
			['steps', 0, 'elements', 0, 'elements', 0, 'defaultValue'],
		]);
	});

	test("a list's initialValues, merged into every added row", () => {
		const list = {
			$type: 'arrayElements',
			name: 'plans',
			initialValues: { plan: 'c' },
			elements: [plan({ defaultValue: 'a' })],
		};

		expect(issuesOf(form(list)).map((issue) => issue.path)).toEqual([['steps', 0, 'elements', 0, 'initialValues']]);
	});

	test.each([
		['object rows', [{ plan: 'a' }, { plan: 'b' }], [plan(), plan({ name: 'note' })]],
		['scalar rows', ['a', 'b'], [plan()]],
	])("a list's own %s", (_label, defaultValue, elements) => {
		const list = { $type: 'arrayElements', name: 'plans', defaultValue, elements };

		expect(issuesOf(form(list)).map((issue) => issue.path)).toEqual([['steps', 0, 'elements', 0, 'defaultValue']]);
	});

	test('a default nested in a container', () => {
		const group = {
			$type: 'fieldSet',
			name: 'billing',
			elements: [plan({ name: 'first', defaultValue: 'a' }), plan({ defaultValue: 'b' })],
		};

		expect(issuesOf(form(group)).map((issue) => issue.path)).toEqual([
			['steps', 0, 'elements', 0, 'elements', 1, 'defaultValue'],
		]);
	});

	test("a container's own defaultValue, with the key inside it named", () => {
		const group = { $type: 'fieldSet', name: 'billing', defaultValue: { plan: 'b' }, elements: [plan()] };

		expect(issuesOf(form(group))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'defaultValue'],
				message: expect.stringMatching(/^The default does not match what this field declares at 'plan': /),
			},
		]);
	});

	test('a default whose value schema cannot check it synchronously', () => {
		expect(issuesOf(form({ $type: 'later', name: 'slow', defaultValue: 'x' }))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'defaultValue'],
				message: expect.stringMatching(/could not be checked/),
			},
		]);
	});
});

test('a config whose defaults its fields declare still validates', () => {
	const config = form(
		plan({ defaultValue: 'a' }),
		plan({ name: 'empty', defaultValue: '' }),
		plan({ name: 'cleared', defaultValue: null }),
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
			minItems: 1,
			initialValues: { plan: 'a' },
			defaultValue: [{ plan: 'a' }],
			elements: [plan({ defaultValue: 'a' })],
		},
		{ $type: 'fieldSet', name: 'billing', elements: [plan({ defaultValue: 'a' })] },
		{ $type: 'later', name: 'slow' },
	);

	expect(issuesOf(config)).toEqual([]);
});
