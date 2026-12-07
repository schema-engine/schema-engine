import { describe, expect, expectTypeOf, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import {
	ArrayElementContract,
	CheckboxElementContract,
	CheckboxGroupElementContract,
	FieldSetContract,
	InputElementContract,
	NumberElementContract,
	SelectElementContract,
} from '@/default-elements';
import { defineInput } from '@/types';
import { logger } from '@/lib/logger';
import { anyValue } from './any-value';

/** An element whose own schema accepts any key, so only forms' own checks read its constraints. */
const loose = defineInput({
	value: anyValue,
	$type: 'loose',
	schema: z.looseObject({ $type: z.literal('loose'), name: z.string() }),
	metadata: { name: 'Loose', category: 'input' },
	render: () => null,
});

/** An element whose value schema throws when asked for its JSON Schema, or to validate. */
const opaque = defineInput({
	value: () => ({
		'~standard': {
			version: 1 as const,
			vendor: 'test',
			validate: () => {
				throw new Error('cannot validate');
			},
			jsonSchema: {
				input: () => {
					throw new Error('no JSON Schema');
				},
				output: () => {
					throw new Error('no JSON Schema');
				},
			},
		},
	}),
	$type: 'opaque',
	schema: z.looseObject({ $type: z.literal('opaque'), name: z.string() }),
	metadata: { name: 'Opaque', category: 'input' },
	render: () => null,
});

/** An element whose value schema validates asynchronously, and rejects. */
const pending = defineInput({
	value: () => ({
		'~standard': {
			version: 1 as const,
			vendor: 'test',
			validate: async () => {
				throw new Error('cannot validate');
			},
		},
	}),
	$type: 'pending',
	schema: z.looseObject({ $type: z.literal('pending'), name: z.string() }),
	metadata: { name: 'Pending', category: 'input' },
	render: () => null,
});

/** An element whose value is a number or a boolean, written by Zod as a JSON Schema `type` list. */
const numberOrFlag = defineInput({
	value: () => z.union([z.number(), z.boolean()]),
	$type: 'number-or-flag',
	schema: z.looseObject({ $type: z.literal('number-or-flag'), name: z.string() }),
	metadata: { name: 'Number or flag', category: 'input' },
	render: () => null,
});

const engine = createFormEngine({
	elements: [
		...[
			InputElementContract,
			CheckboxElementContract,
			NumberElementContract,
			SelectElementContract,
			CheckboxGroupElementContract,
			ArrayElementContract,
			FieldSetContract,
		].map((contract) => ({ ...contract, render: () => null })),
		loose,
		opaque,
		pending,
		numberOrFlag,
	],
});

const options = [
	{ value: 'sports', label: 'Sports' },
	{ value: 'music', label: 'Music' },
];
const interests = { $type: 'checkbox-group', name: 'interests', options };
const plan = { $type: 'select', name: 'plan', options };
const email = { $type: 'input', name: 'email' };

const issuesOf = (elements: unknown[], steps: unknown[] = []) => {
	const result = engine.safeValidateForm({
		id: 'f',
		steps: [{ id: 's', title: 'S', elements }, ...steps],
	});
	return result.success ? [] : result.issues.map(({ path, message }) => ({ path, message }));
};

const watching = (constraint: Record<string, unknown>, $type = 'input') => ({
	$type,
	name: 'watcher',
	constraints: [{ $type: 'show', ...constraint }],
});

describe('a constraint value of the wrong kind for its operator', () => {
	test.each([
		['contains', 'in'],
		['not_contains', 'not_in'],
	])("refuses '%s' with a list and names '%s' as the operator for 'is one of'", (operator, replacement) => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator, value: ['sports', 'music'] })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value'],
				message: expect.stringContaining(`use '${replacement}'`),
			},
		]);
	});

	test('refuses it on an element whose own schema does not check constraints', () => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator: 'contains', value: ['sports'] }, 'loose')]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value'],
				message: expect.stringContaining("use 'in'"),
			},
		]);
	});

	test('refuses it on a step constraint', () => {
		const issues = issuesOf(
			[plan],
			[
				{
					id: 't',
					title: 'T',
					constraints: [{ field: 'plan', operator: 'contains', value: ['sports'], $type: 'show' }],
					elements: [email],
				},
			],
		);

		expect(issues).toEqual([
			{ path: ['steps', 1, 'constraints', 0, 'value'], message: expect.stringContaining("use 'in'") },
		]);
	});

	test.each(['in', 'not_in', 'contains_any', 'contains_all'])("refuses '%s' with one value", (operator) => {
		const issues = issuesOf([interests, watching({ field: 'interests', operator, value: 'sports' })]);

		expect(issues.map(({ path }) => path)).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'value']]);
	});

	test.each<[string, unknown]>([
		['in', [{ a: 1 }]],
		['contains_any', [['sports']]],
		['contains', null],
		['contains', { a: 1 }],
		['equals', { a: 1 }],
		['equals', [['sports']]],
		['greater_than', 'abc'],
		['greater_than', ''],
		['greater_than', '  '],
		['less_than', null],
		['greater_than_or_equal', 'abc'],
		['greater_than_or_equal', ''],
		['less_than_or_equal', null],
		['less_than_or_equal', ['3']],
	])("refuses '%s' with %j, which no source value can match", (operator, value) => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator, value })]);

		expect(issues).toHaveLength(1);
		expect(issues[0]?.path.slice(0, 7)).toEqual(['steps', 0, 'elements', 1, 'constraints', 0, 'value']);
	});

	test('takes no value for the empty checks', () => {
		const watcher = {
			...email,
			name: 'watcher',
			constraints: [{ field: 'email', operator: 'is_empty', $type: 'hide' }],
		};

		expect(issuesOf([email, watcher])).toEqual([]);
	});

	test('refuses an operator that does not exist, at the operator', () => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator: 'one_of', value: ['sports'] })]);

		expect(issues.map(({ path }) => path)).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
	});
});

describe('an operator that does not read the kind of value the source field holds', () => {
	test.each([
		['equals', 'sports', "use 'contains'"],
		['not_equals', 'sports', "use 'not_contains'"],
		['in', ['sports'], "'in' reads one value"],
		['not_in', ['sports'], "'not_in' reads one value"],
		['greater_than', 1, "'greater_than' reads one value"],
		['less_than', 1, "'less_than' reads one value"],
		['greater_than_or_equal', 1, "'greater_than_or_equal' reads one value"],
		['less_than_or_equal', 1, "'less_than_or_equal' reads one value"],
	])("refuses '%s' %j on a list field", (operator, value, message) => {
		const issues = issuesOf([interests, watching({ field: 'interests', operator, value })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining(message),
			},
		]);
	});

	test.each([
		['contains_any', ['sports'], "'contains_any' reads a list"],
		['contains_all', ['sports'], "'contains_all' reads a list"],
		['equals', ['sports'], "use 'in'"],
		['not_equals', ['sports'], "use 'not_in'"],
	])("refuses '%s' %j on a one-value field", (operator, value, message) => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator, value })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining(message),
			},
		]);
	});

	test.each([
		[interests, 'contains', 'sports'],
		[interests, 'not_contains', 'sports'],
		[interests, 'equals', ['music', 'sports']],
		[interests, 'contains_any', ['sports']],
		[interests, 'contains_all', ['sports', 'music']],
		[interests, 'is_empty', undefined],
		[plan, 'equals', 'sports'],
		[plan, 'in', ['sports', 'music']],
		[email, 'contains', '@example.com'],
		[{ $type: 'loose', name: 'free' }, 'equals', 'anything'],
		[{ $type: 'loose', name: 'free' }, 'contains_any', ['anything']],
	])('accepts %j with %s %j', (source, operator, value) => {
		const field = (source as { name: string }).name;
		expect(issuesOf([source, watching({ field, operator, value })])).toEqual([]);
	});

	test('reads the source of a constraint in an array row next to the field that declares it', () => {
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			initialValues: { topics: [], email: '' },
			elements: [
				{ $type: 'checkbox-group', name: 'topics', options },
				{ ...email, constraints: [{ field: 'topics', operator: 'equals', value: 'sports', $type: 'show' }] },
			],
		};

		expect(issuesOf([contacts])).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining("use 'contains'"),
			},
		]);
	});

	test('reads a select with multiple as a list, from its own config', () => {
		const tags = { ...plan, multiple: true };

		expect(issuesOf([tags, watching({ field: 'plan', operator: 'contains', value: 'sports' })])).toEqual([]);
		expect(
			issuesOf([tags, watching({ field: 'plan', operator: 'in', value: ['sports'] })]).map(({ path }) => path),
		).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
	});

	test('reads a select with text and number options as one value that may be text', () => {
		const mixed = { ...plan, options: [...options, { value: 1, label: 'One' }] };

		expect(issuesOf([mixed, watching({ field: 'plan', operator: 'contains', value: 'sp' })])).toEqual([]);
		expect(
			issuesOf([mixed, watching({ field: 'plan', operator: 'contains_any', value: ['sports'] })]).map(
				({ path }) => path,
			),
		).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
	});

	test('refuses contains on a number field, which holds no text', () => {
		const age = { $type: 'number', name: 'age' };

		expect(issuesOf([age, watching({ field: 'age', operator: 'contains', value: '1' })])).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining("'contains' reads text or a list"),
			},
		]);
		expect(issuesOf([age, watching({ field: 'age', operator: 'greater_than', value: 18 })])).toEqual([]);
		expect(issuesOf([age, watching({ field: 'age', operator: 'greater_than_or_equal', value: 3.5 })])).toEqual([]);
		expect(issuesOf([age, watching({ field: 'age', operator: 'less_than_or_equal', value: '18' })])).toEqual([]);
	});

	test.each(['greater_than', 'less_than', 'greater_than_or_equal', 'less_than_or_equal'])(
		"refuses '%s' on a boolean field, which holds no number",
		(operator) => {
			const agree = { $type: 'checkbox', name: 'agree' };

			expect(issuesOf([agree, watching({ field: 'agree', operator, value: 0 })])).toEqual([
				{
					path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
					message: expect.stringContaining(`'${operator}' compares numbers`),
				},
			]);
		},
	);

	test('reads a sibling inside a named group by its dotted path', () => {
		const address = {
			$type: 'fieldSet',
			name: 'address',
			elements: [
				{ $type: 'checkbox-group', name: 'topics', options },
				{ ...email, constraints: [{ field: 'topics', operator: 'equals', value: 'sports', $type: 'show' }] },
			],
		};

		expect(issuesOf([address]).map(({ path }) => path)).toEqual([
			['steps', 0, 'elements', 0, 'elements', 1, 'constraints', 0, 'operator'],
		]);
	});

	test('does not check a field whose value schema cannot write its JSON Schema', () => {
		const source = { $type: 'opaque', name: 'source' };

		expect(issuesOf([source, watching({ field: 'source', operator: 'contains_any', value: ['a'] })])).toEqual([]);
	});

	test('reads an array of rows as a list', () => {
		const tags = { $type: 'arrayElements', name: 'tags', elements: [{ $type: 'input', name: 'tag' }] };

		expect(issuesOf([tags, watching({ field: 'tags', operator: 'contains', value: 'a' })])).toEqual([]);
		expect(
			issuesOf([tags, watching({ field: 'tags', operator: 'in', value: ['a'] })]).map(({ path }) => path),
		).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
	});

	describe('an array of record rows', () => {
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			initialValues: { email: '' },
			elements: [{ ...email }],
		};

		test.each([
			['contains', 'a'],
			['not_contains', 'a'],
			['contains_any', ['a']],
			['contains_all', ['a']],
			['equals', ['a']],
			['not_equals', ['a']],
			['equals', 'a'],
			['in', ['a']],
			['not_in', ['a']],
			['greater_than', 1],
			['less_than_or_equal', 1],
		])("refuses '%s' %j, naming only the operators a list of records answers", (operator, value) => {
			expect(issuesOf([contacts, watching({ field: 'contacts', operator, value })])).toEqual([
				{
					path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
					message: expect.stringMatching(
						/compare items of a list of values.*'is_empty' or 'is_not_empty'\.$/,
					),
				},
			]);
		});

		test.each([
			['is_empty', undefined],
			['is_not_empty', undefined],
			['equals', []],
		])("accepts '%s' %j", (operator, value) => {
			expect(issuesOf([contacts, watching({ field: 'contacts', operator, value })])).toEqual([]);
		});

		test('reads a one-child array with a group child as record rows', () => {
			const people = {
				$type: 'arrayElements',
				name: 'people',
				elements: [{ $type: 'fieldSet', name: 'person', elements: [{ ...email }] }],
			};

			expect(
				issuesOf([people, watching({ field: 'people', operator: 'contains', value: 'a' })]).map(
					({ path }) => path,
				),
			).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
		});
	});

	test('reads a step constraint against the field of an earlier step', () => {
		const issues = issuesOf(
			[interests],
			[
				{
					id: 't',
					title: 'T',
					constraints: [{ field: 'interests', operator: 'equals', value: 'sports', $type: 'show' }],
					elements: [email],
				},
			],
		);

		expect(issues).toEqual([
			{ path: ['steps', 1, 'constraints', 0, 'operator'], message: expect.stringContaining("use 'contains'") },
		]);
	});
});

const inGroup = (field: string) => ({
	$type: 'fieldSet',
	name: 'address',
	elements: [watching({ field, operator: 'is_empty' })],
});
const inRow = (field: string) => ({
	$type: 'arrayElements',
	name: 'contacts',
	initialValues: { watcher: '' },
	elements: [watching({ field, operator: 'is_empty' })],
});

/** A second step shown when `$.plan` equals `value`. */
const planStep = (value: string) => ({
	id: 't',
	title: 'T',
	constraints: [{ field: '$.plan', operator: 'equals', value, $type: 'show' }],
	elements: [email],
});

describe('a constraint source that is no field the config declares', () => {
	let formCount = 0;
	/** The issues and the warnings of a form, under an id of its own, since a warning is logged once per form. */
	const reportOf = (elements: unknown[], steps: unknown[] = []) => {
		const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
		try {
			formCount += 1;
			const result = engine.safeValidateForm({
				id: `w${formCount}`,
				steps: [{ id: 's', title: 'S', elements }, ...steps],
			});
			return {
				issues: result.success ? [] : result.issues.map(({ path }) => path),
				warnings: warn.mock.calls.map(([message]) => message),
			};
		} finally {
			warn.mockRestore();
		}
	};

	test('warns, naming the operator, the source and the path it resolved to, and passes the form', () => {
		expect(reportOf([plan, watching({ field: 'plans', operator: 'equals', value: 'sports' })])).toEqual({
			issues: [],
			warnings: [
				expect.stringMatching(/steps\[0\]\.elements\[1\]\.constraints\[0\]\.field.*'equals'.*'plans'.*'plans'/),
			],
		});
	});

	test('warns once per form, however often the form is validated', () => {
		const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
		try {
			const form = {
				id: 'repeated',
				steps: [{ id: 's', title: 'S', elements: [watching({ field: 'nope', operator: 'is_empty' })] }],
			};
			engine.safeValidateForm(form);
			engine.safeValidateForm(form);
			expect(warn).toHaveBeenCalledTimes(1);

			engine.safeValidateForm({ ...form, id: 'another' });
			createFormEngine({ elements: [{ ...InputElementContract, render: () => null }] }).safeValidateForm(form);
			expect(warn).toHaveBeenCalledTimes(3);
		} finally {
			warn.mockRestore();
		}
	});

	test('resolves a bare name next to the declaring element, so a top-level element reaches a group child only by its dotted path', () => {
		const address = { $type: 'fieldSet', name: 'address', elements: [{ ...plan }] };

		expect(
			reportOf([address, watching({ field: 'plan', operator: 'equals', value: 'sports' })]).warnings,
		).toHaveLength(1);
		expect(reportOf([address, watching({ field: 'address.plan', operator: 'equals', value: 'sports' })])).toEqual({
			issues: [],
			warnings: [],
		});
	});

	test('resolves a bare name inside a group or a row next to it, and $. anchors a name at the form root', () => {
		expect(reportOf([plan, inGroup('plan')]).warnings).toEqual([expect.stringContaining("'address.plan'")]);
		expect(reportOf([plan, inGroup('$.plan')])).toEqual({ issues: [], warnings: [] });
		expect(reportOf([plan, inRow('plan')]).warnings).toEqual([expect.stringContaining("'contacts.plan'")]);
		expect(reportOf([plan, inRow('$.plan')])).toEqual({ issues: [], warnings: [] });
	});

	test('suggests $. only for a bare name inside a group or a row', () => {
		const [nested] = reportOf([plan, inGroup('plans')]).warnings;
		const [anchored] = reportOf([plan, inGroup('$.plans')]).warnings;
		const [dotted] = reportOf([plan, watching({ field: 'address.plan', operator: 'is_empty' })]).warnings;
		const [top] = reportOf([plan, watching({ field: 'plans', operator: 'is_empty' })]).warnings;

		expect(nested).toContain("'$.plans' names a top-level field");
		expect(anchored).toContain("reads '$.plans', which resolves to 'plans'");
		for (const warning of [anchored, dotted, top]) expect(warning).not.toContain('names a top-level field');
	});

	test.each([
		[
			'a group',
			(field: string) => ({
				...inGroup(field),
				elements: [watching({ field, operator: 'equals', value: 'golf' })],
			}),
		],
		[
			'a row',
			(field: string) => ({
				...inRow(field),
				elements: [watching({ field, operator: 'equals', value: 'golf' })],
			}),
		],
	])('checks the value of a $. source in %s against the root field it anchors to', (_, container) => {
		expect(reportOf([plan, container('$.plan')]).issues).toEqual([
			['steps', 0, 'elements', 1, 'elements', 0, 'constraints', 0, 'value'],
		]);
	});

	test('resolves a $. source of a step constraint at the root, and checks its value', () => {
		const accepted = reportOf([plan], [planStep('sports')]);
		expect(accepted.issues).toEqual([]);
		expect(accepted.warnings.filter((message) => message.includes('constraints'))).toEqual([]);
		expect(reportOf([plan], [planStep('golf')]).issues).toEqual([['steps', 1, 'constraints', 0, 'value']]);
	});

	test('accepts a dotted source that names one row of an array', () => {
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			initialValues: { email: '' },
			elements: [{ ...email }],
		};

		expect(reportOf([contacts, watching({ field: 'contacts.0.email', operator: 'is_empty' })])).toEqual({
			issues: [],
			warnings: [],
		});
	});

	test('leaves a step constraint on no field to the step check, so it is reported once, as an issue', () => {
		const report = reportOf(
			[email],
			[
				{
					id: 't',
					title: 'T',
					constraints: [{ field: 'nope', operator: 'is_empty', $type: 'show' }],
					elements: [plan],
				},
			],
		);

		expect(report.issues).toEqual([['steps', 1, 'constraints', 0, 'field']]);
		expect(report.warnings.filter((message) => message.includes('constraints'))).toEqual([]);
	});

	describe('under strict validation', () => {
		const strictForm = (elements: unknown[]) => ({ id: 'strict', steps: [{ id: 's', title: 'S', elements }] });

		test('refuses the source as an issue at the constraint, with the message it would warn, and logs nothing', () => {
			const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
			try {
				const result = engine.safeValidateForm(strictForm([plan, inGroup('plans')]), { strict: true });
				expect(result.success ? [] : result.issues).toEqual([
					{
						path: ['steps', 0, 'elements', 1, 'elements', 0, 'constraints', 0, 'field'],
						message: expect.stringMatching(
							/'is_empty' reads 'plans', which resolves to 'address\.plans'.*'\$\.plans'/,
						),
						code: 'forms/unresolved-constraint-source',
						params: { field: 'plans', operator: 'is_empty', resolved: 'address.plans' },
					},
				]);
				expect(() => engine.validateForm(strictForm([plan, inGroup('plans')]), { strict: true })).toThrow(
					/address\.plans/,
				);
				expect(warn).not.toHaveBeenCalled();
			} finally {
				warn.mockRestore();
			}
		});

		test('resolves a source the same way in a form this engine normalized as in its JSON, for a list item too', () => {
			const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
			try {
				const json = strictForm([
					email,
					{
						$type: 'arrayElements',
						name: 'tags',
						elements: [watching({ field: 'email', operator: 'is_empty' })],
					},
				]);
				const issues = (input: unknown) => {
					const result = engine.safeValidateForm(input, { strict: true });
					return result.success ? [] : result.issues;
				};
				expect(issues(engine.validateForm(json))).toEqual(issues(json));
				expect(issues(json)).toHaveLength(1);
			} finally {
				warn.mockRestore();
			}
		});

		test('refuses the item of a list of values as a source, since the list holds the values, not a field inside it', () => {
			const tags = { $type: 'arrayElements', name: 'tags', elements: [{ $type: 'input', name: 'tag' }] };
			const json = strictForm([tags, watching({ field: 'tags.tag', operator: 'equals', value: 'x' })]);
			for (const input of [json, engine.validateForm(json)]) {
				const result = engine.safeValidateForm(input, { strict: true });
				expect(result.success ? [] : result.issues.map(({ code }) => code)).toEqual([
					'forms/unresolved-constraint-source',
				]);
			}
		});

		test('reads a list of lists as a list, which contains answers', () => {
			const matrix = {
				$type: 'arrayElements',
				name: 'matrix',
				elements: [{ $type: 'arrayElements', name: 'row', elements: [{ $type: 'input', name: 'cell' }] }],
			};
			const json = strictForm([matrix, watching({ field: 'matrix', operator: 'contains', value: 'x' })]);
			expect(engine.safeValidateForm(json, { strict: true }).success).toBe(true);
			expect(engine.safeValidateForm(json).success).toBe(true);
		});

		test('keeps the values schema type when the options are a variable that also sets strict', () => {
			const options = { values: z.object({ plan: z.string() }), strict: true };
			const literal = engine.validateForm(strictForm([plan]), { values: options.values, strict: true });
			expectTypeOf(engine.validateForm(strictForm([plan]), options)).toEqualTypeOf<typeof literal>();
			expectTypeOf(engine.safeValidateForm(strictForm([plan]), options)).toEqualTypeOf<
				ReturnType<typeof engine.safeValidateForm<typeof options.values>>
			>();
		});

		test('passes a source the config declares', () => {
			expect(engine.safeValidateForm(strictForm([plan, inGroup('$.plan')]), { strict: true }).success).toBe(true);
		});

		test('checks a form this engine already normalized without it', () => {
			const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
			try {
				const normalized = engine.validateForm(
					strictForm([watching({ field: 'nope', operator: 'is_empty' }), plan, inGroup('plans')]),
				);
				const result = engine.safeValidateForm(normalized, { strict: true });
				expect(result.success ? [] : result.issues.map(({ path }) => path)).toEqual([
					['steps', 0, 'elements', 0, 'constraints', 0, 'field'],
					['steps', 0, 'elements', 2, 'elements', 0, 'constraints', 0, 'field'],
				]);
				expect(engine.safeValidateForm(normalized).success).toBe(true);
			} finally {
				warn.mockRestore();
			}
		});
	});

	test('refuses a field name with a $ segment, the root anchor', () => {
		expect(reportOf([{ ...email, name: '$' }]).issues).toEqual([['steps', 0, 'elements', 0, 'name']]);
		expect(reportOf([{ ...email, name: 'address.$' }]).issues).toEqual([['steps', 0, 'elements', 0, 'name']]);
		expect(reportOf([{ $type: 'fieldSet', name: '$', elements: [email] }]).issues).toEqual([
			['steps', 0, 'elements', 0, 'name'],
		]);
	});
});

describe('a constraint value its source field could never hold', () => {
	const agree = { $type: 'checkbox', name: 'agree' };

	test.each<[unknown, string, unknown, unknown[]]>([
		[agree, 'equals', 'true', ['value']],
		[agree, 'not_equals', 'false', ['value']],
		[plan, 'equals', 'golf', ['value']],
		[plan, 'in', ['sports', 'golf'], ['value', 1]],
		[plan, 'not_in', ['golf'], ['value', 0]],
		[interests, 'contains', 'golf', ['value']],
		[interests, 'contains', '', ['value']],
		[interests, 'contains_any', [''], ['value', 0]],
		[interests, 'contains_any', ['sports', 'golf'], ['value', 1]],
		[interests, 'contains_all', ['golf'], ['value', 0]],
		[interests, 'equals', ['sports', 'golf'], ['value']],
		[{ $type: 'number', name: 'age' }, 'equals', '18', ['value']],
	])('refuses %j with %s %j', (source, operator, value, at) => {
		const field = (source as { name: string }).name;
		const issues = issuesOf([source, watching({ field, operator, value })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, ...at],
				message: expect.stringMatching(new RegExp(`'${operator}'.*'${field}'`)),
			},
		]);
	});

	test('reads the kind of a field whose JSON Schema type is a list of types', () => {
		const field = { $type: 'number-or-flag', name: 'score' };

		expect(issuesOf([field, watching({ field: 'score', operator: 'contains', value: 1 })])).toEqual([
			expect.objectContaining({ path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'] }),
		]);
	});

	test('refuses contains with a number on a text field, since text contains takes text', () => {
		expect(issuesOf([email, watching({ field: 'email', operator: 'contains', value: 1 })])).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value'],
				message: expect.stringMatching(/'contains'.*'email'.*text/),
			},
		]);
	});

	test.each<[unknown, string, unknown]>([
		[agree, 'equals', true],
		[plan, 'equals', 'sports'],
		[plan, 'equals', ''],
		[plan, 'equals', null],
		[plan, 'in', ['sports', '']],
		[interests, 'contains_all', ['sports', 'music']],
		[interests, 'equals', []],
		[email, 'contains', '@example'],
		[{ $type: 'loose', name: 'free' }, 'equals', 'anything'],
		[{ $type: 'opaque', name: 'free' }, 'equals', 'anything'],
		[{ $type: 'pending', name: 'free' }, 'equals', 'anything'],
	])('accepts %j with %s %j', (source, operator, value) => {
		const field = (source as { name: string }).name;

		expect(issuesOf([source, watching({ field, operator, value })])).toEqual([]);
	});

	test('reports a value of a step constraint at the step', () => {
		const issues = issuesOf(
			[plan],
			[
				{
					id: 't',
					title: 'T',
					constraints: [{ field: 'plan', operator: 'equals', value: 'golf', $type: 'show' }],
					elements: [email],
				},
			],
		);

		expect(issues.map(({ path }) => path)).toEqual([['steps', 1, 'constraints', 0, 'value']]);
	});
});
