import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { defineRecipeSpec } from '@/recipes/define-recipe-spec';
import {
	ArrayElementContract,
	CheckboxElementContract,
	CheckboxGroupElementContract,
	NumberElementContract,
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

const wizard = defineFormRecipe(
	defineRecipeSpec({
		$type: 'steps',
		kind: 'wizard',
		metadata: { name: 'Steps' },
		slotSchemas: { actions: z.strictObject({}) },
	}),
	{},
);

/** A rule whose handler throws when the engine builds it. */
const fragile = {
	$type: 'fragile',
	schema: z.looseObject({ $type: z.literal('fragile') }),
	metadata: { name: 'Fragile' },
	category: 'string',
	handler: () => {
		throw new Error('no good');
	},
} as const;

const engine = createFormEngine({
	elements: [
		...[
			InputElementContract,
			SelectElementContract,
			CheckboxGroupElementContract,
			SliderElementContract,
			ArrayElementContract,
			CheckboxElementContract,
			NumberElementContract,
			SubmitButtonElementContract,
		].map((contract) => ({ ...contract, render: () => null })),
		field,
	],
	recipes: [singleStep, wizard],
	validations: [fragile],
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
const codesOf = (config: unknown, strict = false) => {
	const result = engine.safeValidateForm(config, { strict });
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
			{
				path: ['payload', '__metadata'],
				code: 'forms/reserved-segment',
				params: { segment: '__metadata', key: '__metadata' },
			},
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

	const contacts = {
		$type: 'arrayElements',
		name: 'contacts',
		initialValues: { email: '' },
		elements: [{ $type: 'input', name: 'email' }],
	};
	const agreed = { $type: 'checkbox', name: 'agreed' };
	const age = { $type: 'number', name: 'age' };

	test.each<[string, Record<string, unknown>, string, unknown, string, string[]]>([
		['a list of records', contacts, 'contains', 'a', 'rows', ['is_empty', 'is_not_empty']],
		['a list, with one value', interests, 'equals', 'sports', 'list', ['contains']],
		[
			'a list, with a list operator for one value',
			interests,
			'in',
			['sports'],
			'list',
			['contains', 'contains_any', 'contains_all'],
		],
		['one value, with a list operator', plan, 'contains_any', ['sports'], 'text', ['in']],
		['one value, compared with a list', plan, 'not_equals', ['sports'], 'text', ['not_in']],
		['a boolean, compared as a number', agreed, 'greater_than', 1, 'boolean', ['equals']],
		['a number, read as text', age, 'contains', 1, 'scalar', ['equals', 'in']],
	])(
		"an operator that cannot read %s is 'forms/constraint-kind' with the kind and the operators to use",
		(_label, source, operator, value, kind, use) => {
			const watcher = {
				$type: 'input',
				name: 'watcher',
				constraints: [{ $type: 'show', field: source.name, operator, value }],
			};

			expect(codesOf(formOf([source, watcher]))).toEqual([
				{
					path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
					code: 'forms/constraint-kind',
					params: { field: source.name, operator, kind, use },
				},
			]);
		},
	);

	test("a value that is not text, for 'contains' on a text field, is 'forms/constraint-text-value' with the value", () => {
		const email = { $type: 'input', name: 'email' };
		const watcher = {
			$type: 'input',
			name: 'watcher',
			constraints: [{ $type: 'show', field: 'email', operator: 'contains', value: 5 }],
		};

		expect(codesOf(formOf([email, watcher]))).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value'],
				code: 'forms/constraint-text-value',
				params: { field: 'email', operator: 'contains', value: 5 },
			},
		]);
	});

	test("a rule whose handler throws while it is built is 'forms/rule-not-built' with its $type and the reason", () => {
		expect(codesOf(formOf([{ $type: 'input', name: 'code', rules: [{ $type: 'fragile' }] }]))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'rules', 0, '$type'],
				code: 'forms/rule-not-built',
				params: { type: 'fragile', reason: 'no good' },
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

	test("under strict, a source the form declares no field at is 'forms/unresolved-constraint-source' with the field and its path", () => {
		const watcher = {
			$type: 'input',
			name: 'watcher',
			constraints: [{ $type: 'show', field: 'nope', operator: 'is_empty' }],
		};

		expect(codesOf(formOf([plan, watcher]), true)).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'field'],
				code: 'forms/unresolved-constraint-source',
				params: { field: 'nope', operator: 'is_empty', resolved: 'nope' },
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

	test("a wizard recipe for one step is 'forms/recipe-step-count' too", () => {
		expect(codesOf(formOf([plan], { view: { $type: 'steps' } }))).toEqual([
			{
				path: ['view', '$type'],
				code: 'forms/recipe-step-count',
				params: { recipe: 'steps', kind: 'wizard', steps: 1 },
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
});
