import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defaultElementContracts } from '@/default-elements';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { anyValue } from './any-value';

const custom = ($type: string, schema: z.ZodMiniType) =>
	defineInput({ value: anyValue, $type, schema, metadata: { name: $type, category: 'input' }, render: () => null });

const engine = createFormEngine({
	elements: [
		...defaultElementContracts.all().map((contract) => ({ ...contract, render: () => null })),
		custom('extended', z.extend(BaseFieldSchema, { $type: z.literal('extended') })),
		custom('open', z.looseObject({ $type: z.literal('open'), name: z.string() })),
	],
});

/** What each default element needs besides `$type` and `name`. */
const required: Record<string, Record<string, unknown>> = {
	select: { options: [{ value: 'a', label: 'A' }] },
	radio: { options: [{ value: 'a', label: 'A' }] },
	'checkbox-group': { options: [{ value: 'a', label: 'A' }] },
	combobox: { options: [{ value: 'a', label: 'A' }] },
	'masked-input': { mask: '00' },
	arrayElements: { elements: [{ $type: 'input', name: 'item' }] },
	fieldSet: { elements: [{ $type: 'input', name: 'inner' }] },
};

const element = ($type: string, extra: Record<string, unknown> = {}) => ({
	$type,
	name: 'field',
	...required[$type],
	...extra,
});

const codesOf = (...elements: unknown[]) => {
	const result = engine.safeValidateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements }] });
	return result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }));
};

const at = (...path: PropertyKey[]) => ['steps', 0, 'elements', 0, ...path];

describe('an element config', () => {
	test.each(defaultElementContracts.keys())("of '%s' refuses a key it does not declare", ($type) => {
		expect(codesOf(element($type))).toEqual([]);
		expect(codesOf(element($type, { bogus: true }))).toEqual([
			{ path: at('bogus'), code: 'forms/unknown-element-key', params: { type: $type, key: 'bogus' } },
		]);
	});

	test('takes readOnly, as the DOM and React name it, and refuses the lowercase readonly', () => {
		const form = engine.validateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [element('textarea', { readOnly: true })] }],
		});

		expect(form.steps[0]?.elements[0]).toMatchObject({ readOnly: true });
		expect(codesOf(element('textarea', { readonly: true }))).toEqual([
			{ path: at('readonly'), code: 'forms/unknown-element-key', params: { type: 'textarea', key: 'readonly' } },
		]);
	});

	test.each([
		['input-otp', 'pattern', 'numeric'],
		['checkbox', 'checked', true],
		['checkbox', 'form', 'other-form'],
		['switch', 'size', 'lg'],
	])("of '%s' no longer takes %s", ($type, key, value) => {
		expect(codesOf(element($type, { [key]: value }))).toEqual([
			{ path: at(key), code: 'forms/unknown-element-key', params: { type: $type, key } },
		]);
	});

	test('of input-otp names its characters allowedCharacters', () => {
		expect(codesOf(element('input-otp', { allowedCharacters: 'alphanumeric' }))).toEqual([]);
	});

	test.each([
		[
			'a choice option',
			element('select', { options: [{ value: 'a', label: 'A', lable: 'A' }] }),
			['options', 0, 'lable'],
		],
		[
			'a constraint',
			element('input', {
				constraints: [{ field: 'other', operator: 'in', value: ['x'], $type: 'show', values: ['y'] }],
			}),
			['constraints', 0, 'values'],
		],
		['the grid', element('input', { grid: { bogus: 1 } }), ['grid', 'bogus']],
		[
			'a constraint of an element whose schema is open',
			element('open', {
				constraints: [{ field: 'other', operator: 'in', value: ['x'], $type: 'show', values: ['y'] }],
			}),
			['constraints', 0, 'values'],
		],
	])('refuses an unknown key of %s at the key', (_, config, path) => {
		expect(codesOf(config)).toEqual([
			{ path: at(...path), code: 'forms/unknown-element-key', params: { type: config.$type, key: path.at(-1) } },
		]);
	});

	test.each(['select', 'radio', 'checkbox-group', 'combobox'])(
		'of %s takes an option description and refuses an unknown key beside it',
		($type) => {
			const options = [{ value: 'a', label: 'A', description: 'About A', lable: 'A' }];

			expect(codesOf(element($type, { options }))).toEqual([
				{
					path: at('options', 0, 'lable'),
					code: 'forms/unknown-element-key',
					params: { type: $type, key: 'lable' },
				},
			]);
		},
	);

	test("refuses an unknown key of a step constraint with Zod's own code", () => {
		const result = engine.safeValidateForm({
			id: 'f',
			steps: [
				{ id: 'one', title: 'One', elements: [element('input', { name: 'plan' })] },
				{
					id: 'two',
					title: 'Two',
					elements: [element('input')],
					constraints: [{ field: 'plan', operator: 'equals', value: 'pro', $type: 'show', when: 'now' }],
				},
			],
		});

		expect(result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }))).toEqual([
			{ path: ['steps', 1, 'constraints', 0, 'when'], code: 'unrecognized_keys', params: { keys: ['when'] } },
		]);
	});

	test('reports the unknown key of a child at the child', () => {
		expect(codesOf(element('fieldSet', { elements: [{ $type: 'input', name: 'inner', lable: 'Inner' }] }))).toEqual(
			[
				{
					path: at('elements', 0, 'lable'),
					code: 'forms/unknown-element-key',
					params: { type: 'input', key: 'lable' },
				},
			],
		);
	});

	test("keeps 'forms/no-child-path', not an unknown key, for elements on an element that holds none", () => {
		expect(codesOf(element('submit', { elements: [] }))).toEqual([
			{ path: at('elements'), code: 'forms/no-child-path', params: { type: 'submit' } },
		]);
	});

	test('of a custom element built on BaseFieldSchema is strict, and one with an open schema keeps its keys', () => {
		expect(codesOf(element('extended', { bogus: 1 }))).toEqual([
			{ path: at('bogus'), code: 'forms/unknown-element-key', params: { type: 'extended', key: 'bogus' } },
		]);
		const form = engine.validateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [element('open', { extra: 1 })] }],
		});
		expect(form.steps[0]?.elements[0]).toMatchObject({ extra: 1 });
	});

	test('refuses an unknown key through validateElement too', () => {
		expect(() => engine.validateElement(element('input', { bogus: 1 }))).toThrow(/bogus/);
	});

	test('is closed in the exported JSON Schema', () => {
		const schema = engine.generateFormConfigSchema({ io: 'input' }) as { $defs: Record<string, object> };

		expect(schema.$defs['element:textarea']).toMatchObject({ additionalProperties: false });
		expect(schema.$defs['element:textarea']).toHaveProperty('properties.readOnly');
		const select = schema.$defs['element:select'] as { properties: { options: { items: { $ref: string } } } };
		const option = schema.$defs[select.properties.options.items.$ref.replace('#/$defs/', '')];
		expect(option).toMatchObject({ additionalProperties: false });
	});
});
