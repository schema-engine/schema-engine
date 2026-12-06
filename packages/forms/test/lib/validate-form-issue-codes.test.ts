import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { defineRecipeSpec } from '@/recipes/define-recipe-spec';
import {
	CheckboxGroupElementContract,
	InputElementContract,
	SelectElementContract,
	SliderElementContract,
	SubmitButtonElementContract,
} from '@/default-elements';
import { defineInput } from '@/types';
import { anyValue } from './any-value';

/** An element whose name is checked by forms alone, so a reserved name reaches forms' own check. */
const field = defineInput({
	value: anyValue,
	$type: 'field',
	schema: z.looseObject({ $type: z.literal('field'), id: z.optional(z.string()), name: z.string() }),
	metadata: { name: 'Field', category: 'input' },
	render: () => null,
});

const singleStep = defineFormRecipe(
	defineRecipeSpec({ $type: 'single', kind: 'single-step', metadata: { name: 'Single' }, slotSchemas: {} }),
	{},
);

const engine = createFormEngine({
	elements: [
		...[
			InputElementContract,
			SelectElementContract,
			CheckboxGroupElementContract,
			SliderElementContract,
			SubmitButtonElementContract,
		].map((contract) => ({ ...contract, render: () => null })),
		field,
	],
	recipes: [singleStep],
});

const options = [
	{ value: 'sports', label: 'Sports' },
	{ value: 'music', label: 'Music' },
];
const plan = { $type: 'select', name: 'plan', options };
const interests = { $type: 'checkbox-group', name: 'interests', options };

const step = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
	id: 's',
	title: 'S',
	elements,
	...extra,
});

/** What a host words an issue by: its path, code and params, without the English message. */
const codesOf = (config: unknown) => {
	const result = engine.safeValidateForm(config);
	return result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }));
};

const formOf = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
	id: 'f',
	steps: [step(elements)],
	...extra,
});

describe('every issue forms finds itself carries a code and its offending data', () => {
	test.each([
		['__proto__', '__proto__'],
		['__metadata', '__metadata'],
		['address.__private', '__private'],
		['$', '$'],
	])("a field name %s is 'forms/reserved-segment' with the segment", (name, segment) => {
		expect(codesOf(formOf([{ $type: 'field', name }]))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'name'],
				code: 'forms/reserved-segment',
				params: { name, segment },
			},
		]);
	});

	test.each([
		['12', '12'],
		['line.0', '0'],
	])("a field name %s is 'forms/digit-segment' with the segment", (name, segment) => {
		expect(codesOf(formOf([{ $type: 'field', name }]))).toEqual([
			{ path: ['steps', 0, 'elements', 0, 'name'], code: 'forms/digit-segment', params: { name, segment } },
		]);
	});

	test("a reserved payload key is 'forms/reserved-segment', and one that names a field 'forms/payload-names-field'", () => {
		const config = formOf([{ $type: 'input', name: 'email' }], { payload: { __metadata: 1, email: 'x' } });

		expect(codesOf(config)).toEqual([
			{ path: ['payload', '__metadata'], code: 'forms/reserved-segment', params: { segment: '__metadata' } },
			{ path: ['payload', 'email'], code: 'forms/payload-names-field', params: { key: 'email' } },
		]);
	});

	test("a duplicate step id is 'forms/duplicate-step-id' with the id", () => {
		const config = { id: 'f', steps: [step([plan]), step([{ $type: 'input', name: 'email' }])] };

		expect(codesOf(config)).toEqual([
			{ path: ['steps', 1, 'id'], code: 'forms/duplicate-step-id', params: { id: 's' } },
		]);
	});

	test("constraints on the first step are 'forms/first-step-constraints'", () => {
		const config = {
			id: 'f',
			steps: [step([plan], { constraints: [{ $type: 'show', field: 'plan', operator: 'is_empty' }] })],
		};

		expect(codesOf(config)).toEqual([
			{ path: ['steps', 0, 'constraints'], code: 'forms/first-step-constraints', params: {} },
		]);
	});

	test("a step constraint on a field of no earlier step is 'forms/step-constraint-source' with the step and field", () => {
		const config = {
			id: 'f',
			steps: [
				step([plan]),
				{
					...step([{ $type: 'input', name: 'email' }]),
					id: 't',
					constraints: [{ $type: 'show', field: 'email', operator: 'is_empty' }],
				},
			],
		};

		expect(codesOf(config)).toEqual([
			{
				path: ['steps', 1, 'constraints', 0, 'field'],
				code: 'forms/step-constraint-source',
				params: { step: 't', field: 'email' },
			},
		]);
	});

	test("an operator the source field's kind cannot answer is 'forms/constraint-kind' with the operators to use", () => {
		const watcher = {
			$type: 'input',
			name: 'watcher',
			constraints: [{ $type: 'show', field: 'interests', operator: 'equals', value: 'sports' }],
		};

		expect(codesOf(formOf([interests, watcher]))).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
				code: 'forms/constraint-kind',
				params: { field: 'interests', operator: 'equals', kind: 'list', use: ['contains'] },
			},
		]);
	});

	test("a value the source field can never hold is 'forms/constraint-value' with the value", () => {
		const watcher = {
			$type: 'input',
			name: 'watcher',
			constraints: [{ $type: 'show', field: 'plan', operator: 'in', value: ['sports', 'golf'] }],
		};

		expect(codesOf(formOf([plan, watcher]))).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value', 1],
				code: 'forms/constraint-value',
				params: { field: 'plan', operator: 'in', value: 'golf' },
			},
		]);
	});

	test("bounds no value meets are 'forms/contradictory-bounds' with both bounds", () => {
		expect(codesOf(formOf([{ $type: 'slider', name: 'volume', min: 150 }]))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'min'],
				code: 'forms/contradictory-bounds',
				params: { type: 'slider', lowerKey: 'min', lower: 150, upperKey: 'max', upper: 100 },
			},
		]);
	});

	test("elements on an element that declares no child path are 'forms/no-child-path' with its $type", () => {
		expect(codesOf(formOf([{ $type: 'submit', name: 'send', elements: [] }]))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'elements'],
				code: 'forms/no-child-path',
				params: { type: 'submit' },
			},
		]);
	});

	test("a recipe of the wrong kind for the step count is 'forms/recipe-step-count' with the recipe, kind and steps", () => {
		const config = {
			id: 'f',
			view: { $type: 'single' },
			steps: [step([plan]), { ...step([{ $type: 'input', name: 'email' }]), id: 't' }],
		};

		expect(codesOf(config)).toEqual([
			{
				path: ['view', '$type'],
				code: 'forms/recipe-step-count',
				params: { recipe: 'single', kind: 'single-step', steps: 2 },
			},
		]);
	});

	test("a form with no step is 'forms/no-steps'", () => {
		expect(codesOf({ id: 'f', steps: [] })).toEqual([{ path: ['steps'], code: 'forms/no-steps', params: {} }]);
	});

	test("a form another engine normalized is 'forms/foreign-normalized' with the form id", () => {
		const other = createFormEngine({ elements: [{ ...InputElementContract, render: () => null }] });
		const normalized = other.validateForm(formOf([{ $type: 'input', name: 'email' }]));

		expect(codesOf(normalized)).toEqual([{ path: [], code: 'forms/foreign-normalized', params: { formId: 'f' } }]);
	});

	test('keeps the English message beside the code', () => {
		const result = engine.safeValidateForm(formOf([{ $type: 'field', name: '__metadata' }]));

		expect(result.success ? undefined : result.issues[0]?.message).toMatch(/reserved segment '__metadata'/);
	});
});
