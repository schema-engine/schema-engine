import { describe, expect, test } from 'vitest';
import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
import * as classic from 'zod';
import * as z from 'zod/mini';
import { RegistryError } from '@schema-engine/registry';
import { createFormEngine } from '@/engine/create-form-engine';
import { issuePath } from '@/engine/submission-schema';
import { createFormStateContainer } from '@/state-container/create-form-state-container';
import { defineInput, defineStatic } from '@/types';
import { BaseFieldSchema } from '@/schemas/base-field';
import {
	ArrayElementContract,
	CheckboxElementContract,
	CheckboxGroupElementContract,
	ComboboxElementContract,
	InputElementContract,
	RadioElementContract,
	SelectElementContract,
} from '@/default-elements';
import { withJsonSchema } from '@/json-schema';

const text = defineInput({
	$type: 'text',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
	metadata: { name: 'Text', category: 'input' },
	value: () => z.string(),
	render: () => null,
});

const select = defineInput({
	$type: 'select',
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('select'),
		multiple: z.optional(z.boolean()),
		options: z.array(z.object({ value: z.union([z.string(), z.number()]), label: z.string() })),
	}),
	metadata: { name: 'Select', category: 'input' },
	value: ({ options, multiple }) => {
		const one = z.literal(options.map((option) => option.value));
		return multiple ? z.array(one) : one;
	},
	render: () => null,
});

const fieldSet = defineInput({
	childPaths: [{ keys: ['elements'], list: true }],
	$type: 'fieldSet',
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('fieldSet'),
		elements: z.array(z.looseObject({ $type: z.string() })),
	}),
	metadata: { name: 'Fieldset', category: 'input' },
	render: () => null,
});

const rows = defineInput({
	childPaths: [{ keys: ['elements'], list: true }],
	$type: 'rows',
	containerKind: 'array',
	schema: z.extend(BaseFieldSchema, {
		$type: z.literal('rows'),
		initialValues: z.optional(z.record(z.string(), z.any())),
		elements: z.array(z.looseObject({ $type: z.string() })),
	}),
	metadata: { name: 'Rows', category: 'input' },
	render: () => null,
});

const note = defineStatic({
	$type: 'note',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('note') }),
	metadata: { name: 'Note', category: 'content' },
	render: () => null,
});

/** An input whose value is `value`. */
const leaf = ($type: string, value: StandardSchemaV1) =>
	defineInput({
		$type,
		schema: z.extend(BaseFieldSchema, { $type: z.literal($type) }),
		metadata: { name: $type, category: 'input' },
		value: () => value,
		render: () => null,
	});

const engine = createFormEngine({ elements: [text, select, fieldSet, rows, note] });

type Element = Record<string, unknown>;
const form = (elements: Element[], extra: Record<string, unknown> = {}) =>
	engine.validateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements }], ...extra });

const parse = (config: ReturnType<typeof form>, value: unknown) =>
	engine.submissionSchema(config)['~standard'].validate(value) as {
		value?: unknown;
		issues?: StandardSchemaV1.Issue[];
	};

/** What the container submits once `writes` are made, parsed by the schema of the same config. */
async function submitted(config: ReturnType<typeof form>, writes: Record<string, unknown>, defaults = {}) {
	const container = createFormStateContainer({ config, registry: engine.validations, defaults });
	for (const [path, value] of Object.entries(writes)) container.setValue(path, value);
	const result = await container.submit();
	if (result.outcome !== 'passed') throw new Error(`the submission was ${result.outcome}`);
	return { values: result.values, parsed: parse(config, result.values) };
}

describe('engine.submissionSchema', () => {
	test('a field is its declared value, and the schema parses what the container submits', async () => {
		const config = form([{ $type: 'text', name: 'email' }]);
		const { values, parsed } = await submitted(config, { email: 'ada@example.com' });
		expect(parsed).toEqual({ value: values });
		expect(parse(config, { email: 3 }).issues?.map(issuePath)).toEqual(['email']);
	});

	test('dotted names nest', async () => {
		const config = form([
			{ $type: 'text', name: 'address.street' },
			{ $type: 'text', name: 'address.city' },
		]);
		const { values, parsed } = await submitted(config, { 'address.street': 'Main', 'address.city': 'Rome' });
		expect(values).toEqual({ address: { street: 'Main', city: 'Rome' } });
		expect(parsed.value).toEqual(values);
		expect(parse(config, { address: { street: 1 } }).issues?.map(issuePath)).toEqual(['address.street']);
	});

	test('a named container is an object of its children', async () => {
		const config = form([{ $type: 'fieldSet', name: 'profile', elements: [{ $type: 'text', name: 'first' }] }]);
		const { values, parsed } = await submitted(config, { 'profile.first': 'Ada' });
		expect(values).toEqual({ profile: { first: 'Ada' } });
		expect(parsed.value).toEqual(values);
		expect(parse(config, { profile: { first: 1 } }).issues?.map(issuePath)).toEqual(['profile.first']);
		expect(parse(config, { profile: 'x' }).issues?.map(issuePath)).toEqual(['profile']);
	});

	test('a container of kind array is a list of rows of objects', async () => {
		const config = form([
			{
				$type: 'rows',
				name: 'contacts',
				elements: [
					{ $type: 'text', name: 'name' },
					{ $type: 'text', name: 'email' },
				],
			},
		]);
		const { values, parsed } = await submitted(
			config,
			{ 'contacts.0.name': 'Ada', 'contacts.0.email': 'a@x.io', 'contacts.1.name': 'Bo' },
			{ contacts: [{}, {}] },
		);
		expect(values).toEqual({ contacts: [{ name: 'Ada', email: 'a@x.io' }, { name: 'Bo' }] });
		expect(parsed.value).toEqual(values);
		expect(parse(config, { contacts: [{ name: 'Ada' }, { name: 7 }] }).issues?.map(issuePath)).toEqual([
			'contacts.1.name',
		]);
		expect(parse(config, { contacts: 'no' }).issues?.map(issuePath)).toEqual(['contacts']);
	});

	test('a one-child row is a list of values, and initialValues of a record make rows objects', async () => {
		const scalar = form([{ $type: 'rows', name: 'tags', elements: [{ $type: 'text', name: 'tag' }] }]);
		const { values, parsed } = await submitted(scalar, { 'tags.0': 'a', 'tags.1': 'b' }, { tags: ['', ''] });
		expect(values).toEqual({ tags: ['a', 'b'] });
		expect(parsed.value).toEqual(values);
		expect(parse(scalar, { tags: ['a', 2] }).issues?.map(issuePath)).toEqual(['tags.1']);

		const records = form([
			{ $type: 'rows', name: 'tags', initialValues: { tag: '' }, elements: [{ $type: 'text', name: 'tag' }] },
		]);
		expect(parse(records, { tags: [{ tag: 'a' }] }).issues).toBeUndefined();
		expect(parse(records, { tags: ['a'] }).issues?.map(issuePath)).toEqual(['tags.0']);
	});

	test('payload keys are added as they are', async () => {
		const config = form([{ $type: 'text', name: 'email' }], { payload: { orderId: 7 } });
		const { values, parsed } = await submitted(config, { email: 'a@x.io' });
		expect(values).toEqual({ email: 'a@x.io', orderId: 7 });
		expect(parsed.value).toEqual(values);
	});

	test('a key no field declares is not submitted', async () => {
		const config = form([{ $type: 'text', name: 'email' }]);
		const { values } = await submitted(config, { email: 'a@x.io' }, { stray: 'x', nested: { deep: 1 } });
		expect(values).toEqual({ email: 'a@x.io' });
		expect(parse(config, { email: 'a@x.io', stray: 'x' }).value).toEqual({ email: 'a@x.io' });
	});

	test('a static element contributes no submitted value, in the schema and in what the container submits', async () => {
		const config = form([
			{ $type: 'text', name: 'email' },
			{ $type: 'note', name: 'send' },
			{
				$type: 'fieldSet',
				name: 'profile',
				elements: [
					{ $type: 'text', name: 'first' },
					{ $type: 'note', name: 'hint' },
				],
			},
		]);
		const posted = { email: 'a@x.io', send: { evil: [1, 2, 3] }, profile: { first: 'Ada', hint: 'x' } };
		expect(parse(config, posted).value).toEqual({ email: 'a@x.io', profile: { first: 'Ada' } });
		expect((await submitted(config, posted)).values).toEqual({ email: 'a@x.io', profile: { first: 'Ada' } });
		const schema = withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		}) as {
			properties: Record<string, { properties?: Record<string, unknown> }>;
		};
		expect(Object.keys(schema.properties)).toEqual(['email', 'profile']);
		expect(Object.keys(schema.properties.profile?.properties ?? {})).toEqual(['first']);
	});

	test('a strict submission of the container refuses a value posted under a static name, as undeclared', async () => {
		const config = form([
			{ $type: 'text', name: 'email' },
			{ $type: 'note', name: 'send' },
			{ $type: 'fieldSet', name: 'profile', elements: [{ $type: 'note', name: 'hint' }] },
		]);
		const container = createFormStateContainer({ config, registry: engine.validations });
		const result = await container.submit({
			strict: true,
			values: { email: 'a@x.io', send: { evil: [1] }, profile: { hint: 'x' } },
		});
		expect(result).toEqual({
			outcome: 'invalid',
			refused: [
				{ path: 'send', reason: 'undeclared' },
				{ path: 'profile', reason: 'undeclared' },
			],
		});
	});

	test('an object with nothing to submit, and a container with no children, are left out', async () => {
		const config = form([
			{ $type: 'text', name: 'email' },
			{ $type: 'note', name: 'meta.send' },
			{
				$type: 'fieldSet',
				name: 'aside',
				rules: [{ $type: 'required' }],
				elements: [{ $type: 'note', name: 'hint' }],
			},
			{ $type: 'fieldSet', name: 'empty', elements: [] },
		]);
		const posted = { email: 'a@x.io', meta: { send: 1 }, aside: { hint: 'x' }, empty: { evil: 1 } };
		expect(parse(config, posted).value).toEqual({ email: 'a@x.io' });
		expect((await submitted(config, posted)).values).toEqual({ email: 'a@x.io' });
		expect(engine.submissionSchema(config).partial['~standard'].validate(posted)).toEqual({
			value: { email: 'a@x.io' },
		});
		const schema = withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		}) as {
			properties: Record<string, unknown>;
		};
		expect(Object.keys(schema.properties)).toEqual(['email']);
	});

	test('a config no engine normalized still leaves out a group of only static elements', () => {
		const raw = {
			steps: [
				{
					elements: [
						{ $type: 'text', name: 'email' },
						{ $type: 'fieldSet', name: 'aside', elements: [{ $type: 'note', name: 'hint' }] },
					],
				},
			],
		};
		const schema = engine.submissionSchema(raw);
		expect(schema['~standard'].validate({ email: 'a@x.io', aside: { hint: 'x' } })).toEqual({
			value: { email: 'a@x.io' },
		});
		const json = withJsonSchema(schema)['~standard'].jsonSchema.input({ target: 'draft-2020-12' }) as {
			properties: Record<string, unknown>;
		};
		expect(Object.keys(json.properties)).toEqual(['email']);
	});

	test('an array of static children submits no row data', async () => {
		const config = form([
			{ $type: 'text', name: 'email' },
			{ $type: 'rows', name: 'r', elements: [{ $type: 'note', name: 'n' }] },
			{
				$type: 'rows',
				name: 'pairs',
				elements: [
					{ $type: 'note', name: 'a' },
					{ $type: 'note', name: 'b' },
				],
			},
			{ $type: 'rows', name: 'none', elements: [] },
			{ $type: 'rows', name: 'boxes', elements: [{ $type: 'fieldSet', name: 'box', elements: [] }] },
			{
				$type: 'rows',
				name: 'asides',
				elements: [{ $type: 'fieldSet', name: 'aside', elements: [{ $type: 'note', name: 'hint' }] }],
			},
			{ $type: 'rows', name: 'seeded', initialValues: {}, elements: [{ $type: 'note', name: 'n' }] },
		]);
		const posted = {
			email: 'a@x.io',
			r: [{ evil: 1 }, 'x'],
			pairs: [{ a: 1 }],
			none: [{}],
			boxes: [{ box: {} }],
			asides: [{ aside: { hint: 'x' } }],
			seeded: [{ n: 1 }],
		};
		expect(parse(config, posted).value).toEqual({ email: 'a@x.io' });
		expect((await submitted(config, posted)).values).toEqual({ email: 'a@x.io' });
		const schema = withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		}) as {
			properties: Record<string, unknown>;
		};
		expect(Object.keys(schema.properties)).toEqual(['email']);
	});

	test('a form with no field that holds a value submits an empty object', async () => {
		const config = form([{ $type: 'note', name: 'send' }]);
		expect(parse(config, { send: 1 }).value).toEqual({});
		expect((await submitted(config, { send: 1 })).values).toEqual({});
		expect(parse(config, 'x').issues).toHaveLength(1);
	});

	test('a hidden or disabled field, and a field of a skipped step, are absent keys', async () => {
		const config = engine.validateForm({
			id: 'f',
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						{ $type: 'text', name: 'kind', rules: [{ $type: 'required' }] },
						{
							$type: 'text',
							name: 'company',
							rules: [{ $type: 'required' }],
							constraints: [{ field: 'kind', operator: 'equals', value: 'business', $type: 'show' }],
						},
						{ $type: 'text', name: 'locked', disabled: true, rules: [{ $type: 'required' }] },
					],
				},
				{
					id: 'two',
					title: 'Two',
					constraints: [{ field: 'kind', operator: 'equals', value: 'business', $type: 'show' }],
					elements: [{ $type: 'text', name: 'vat', rules: [{ $type: 'required' }] }],
				},
			],
		});
		const { values, parsed } = await submitted(config, { kind: 'personal', company: 'x', locked: 'y', vat: 'z' });
		expect(values).toEqual({ kind: 'personal' });
		expect(parsed.value).toEqual(values);
	});

	test('a key is required only when its field has a required rule and nothing can leave it out', () => {
		const config = form([
			{ $type: 'text', name: 'must', rules: [{ $type: 'required' }] },
			{ $type: 'text', name: 'may' },
			{
				$type: 'text',
				name: 'sometimes',
				rules: [{ $type: 'required' }],
				constraints: [{ field: 'must', operator: 'is_not_empty', value: '', $type: 'show' }],
			},
			{
				$type: 'fieldSet',
				name: 'group',
				disabled: true,
				elements: [{ $type: 'text', name: 'inner', rules: [{ $type: 'required' }] }],
			},
		]);
		expect(parse(config, {}).issues?.map(issuePath)).toEqual(['must']);
		expect(parse(config, { must: 'a' }).issues).toBeUndefined();
	});

	test('an optional field keeps its empty value, and a required one is held to its declaration', () => {
		const config = form([
			{ $type: 'text', name: 'nickname' },
			{ $type: 'select', name: 'size', options: [{ value: 1, label: 'S' }] },
		]);
		expect(parse(config, { nickname: '', size: null }).issues).toBeUndefined();
		expect(parse(config, { nickname: null }).value).toEqual({ nickname: null });
		expect(parse(config, { size: '1' }).issues?.map(issuePath)).toEqual(['size']);
	});

	test('a select declares an enum of its options, an array of it with multiple', () => {
		const single = form([
			{
				$type: 'select',
				name: 'stars',
				options: [
					{ value: 1, label: 'One' },
					{ value: 'two', label: 'Two' },
				],
			},
		]);
		expect(parse(single, { stars: 1 }).issues).toBeUndefined();
		expect(parse(single, { stars: 'two' }).issues).toBeUndefined();
		expect(parse(single, { stars: '1' }).issues?.map(issuePath)).toEqual(['stars']);
		expect(parse(single, { stars: [1] }).issues?.map(issuePath)).toEqual(['stars']);

		const many = form([{ $type: 'select', name: 'stars', multiple: true, options: [{ value: 1, label: 'One' }] }]);
		expect(parse(many, { stars: [1] }).issues).toBeUndefined();
		expect(parse(many, { stars: [2] }).issues?.map(issuePath)).toEqual(['stars.0']);
	});

	test('partial accepts any subset of the keys and any empty value, and still rejects a wrong one', () => {
		const config = form([
			{ $type: 'text', name: 'must', rules: [{ $type: 'required' }] },
			{
				$type: 'fieldSet',
				name: 'group',
				elements: [{ $type: 'text', name: 'inner', rules: [{ $type: 'required' }] }],
			},
		]);
		const { partial } = engine.submissionSchema(config);
		const check = (value: unknown) => partial['~standard'].validate(value) as { issues?: unknown[] };
		expect(check({}).issues).toBeUndefined();
		expect(check({ must: '', group: {} }).issues).toBeUndefined();
		expect(check({ must: 4 }).issues).toHaveLength(1);
	});

	test('partial reports an issue at the deepest path the parse knows: a leaf, in a group or a row', () => {
		const config = form([
			{ $type: 'fieldSet', name: 'group', elements: [{ $type: 'text', name: 'inner' }] },
			{ $type: 'rows', name: 'tags', elements: [{ $type: 'text', name: 'tag' }] },
		]);
		const { partial } = engine.submissionSchema(config);
		const paths = (value: unknown) => (partial['~standard'].validate(value).issues ?? []).map(issuePath);

		expect(paths({ group: { inner: 4 } })).toEqual(['group.inner']);
		expect(paths({ tags: ['a', 4, 5] })).toEqual(['tags.1', 'tags.2']);
		expect(paths({ tags: 'not a list' })).toEqual(['tags']);
	});

	test('exports JSON Schema for the submission', () => {
		const config = form(
			[
				{ $type: 'text', name: 'email', rules: [{ $type: 'required' }] },
				{
					$type: 'select',
					name: 'size',
					options: [
						{ value: 1, label: 'S' },
						{ value: 2, label: 'M' },
					],
				},
			],
			{ payload: { orderId: 7 } },
		);
		const schema = withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		});
		expect(schema).toEqual({
			type: 'object',
			properties: {
				email: { type: 'string' },
				size: { anyOf: [{ enum: [1, 2], type: 'number' }, { const: '' }, { const: null }] },
				orderId: {},
			},
			required: ['email'],
			additionalProperties: false,
		});
		for (const target of ['draft-3', 'draft-7', 'draft-04']) {
			expect(() =>
				withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({ target }),
			).toThrow(`The JSON Schema target '${target}' is not supported for a submission.`);
		}
	});

	test('describes each field by its label, then its help text', () => {
		const config = form([
			{ $type: 'text', name: 'email', label: 'Email', description: 'Where we reply' },
			{ $type: 'text', name: 'nick', label: 'Nickname' },
			{ $type: 'text', name: 'plain' },
			{
				$type: 'fieldSet',
				name: 'address',
				label: 'Address',
				elements: [{ $type: 'text', name: 'city', label: 'City' }],
			},
			{ $type: 'rows', name: 'tags', label: 'Tags', elements: [{ $type: 'text', name: 'tag', label: 'Tag' }] },
		]);

		const { properties } = withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		}) as {
			properties: Record<
				string,
				{
					description?: string;
					properties?: Record<string, { description?: string }>;
					items?: { description?: string };
				}
			>;
		};

		expect(properties.email.description).toBe('Email: Where we reply');
		expect(properties.nick.description).toBe('Nickname');
		expect(properties.plain).not.toHaveProperty('description');
		expect(properties.address.description).toBe('Address');
		expect(properties.address.properties?.city.description).toBe('City');
		expect(properties.tags.description).toBe('Tags');
		expect(properties.tags.items?.description).toBe('Tag');
	});

	test('reads a value schema by the export rule: Zod through the converter, any other by its own JSON Schema', () => {
		const tree = {
			$schema: 'https://json-schema.org/draft/2020-12/schema',
			$ref: '#/$defs/node',
			$defs: {
				node: { type: 'object', properties: { children: { type: 'array', items: { $ref: '#/$defs/node' } } } },
			},
		};
		const recursive: StandardSchemaV1 & StandardJSONSchemaV1 = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: (value) => ({ value }),
				jsonSchema: { input: () => tree, output: () => tree },
			},
		};
		const mixed = createFormEngine({
			elements: [
				leaf('mini', z.string().check(z.minLength(2))),
				leaf('classic', classic.string().min(2)),
				leaf('date', classic.date()),
				leaf('tree', recursive),
			],
		});
		const config = mixed.validateForm({
			id: 'f',
			steps: [
				{
					id: 's',
					title: 'S',
					elements: ['mini', 'classic', 'date', 'tree'].map(($type) => ({
						$type,
						name: $type,
						rules: [{ $type: 'required' }],
					})),
				},
			],
		});
		const schema = withJsonSchema(mixed.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		}) as {
			properties: Record<string, { $ref?: string }>;
			$defs: Record<string, { $ref: string; $defs: Record<string, unknown> }>;
		};
		expect(schema.properties.classic).toEqual(schema.properties.mini);
		expect(schema.properties.date).toEqual({});
		const { $ref } = schema.properties.tree;
		expect($ref).toBe('#/$defs/embedded-1');
		expect(schema.$defs['embedded-1']).toEqual({
			$ref: '#/$defs/embedded-1/$defs/node',
			$defs: {
				node: {
					type: 'object',
					properties: { children: { type: 'array', items: { $ref: '#/$defs/embedded-1/$defs/node' } } },
				},
			},
		});
	});
});

describe('a required rule that is only a warning', () => {
	const config = form([{ $type: 'text', name: 'nickname', rules: [{ $type: 'required', severity: 'warning' }] }]);

	test('leaves the key optional, with its empty value, since a warning never refuses a submission', () => {
		expect(parse(config, {}).issues).toBeUndefined();
		expect(parse(config, { nickname: '' }).issues).toBeUndefined();
		expect(
			withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
		).not.toHaveProperty('required');
	});
});

describe('the empty values of an optional leaf', () => {
	const copy = leaf(
		'copy',
		z.record(z.string(), z.string()).check(z.refine((value) => Object.keys(value).length > 0)),
	);
	const empties = createFormEngine({ elements: [copy, text] });
	const config = empties.validateForm({
		id: 'f',
		steps: [
			{
				id: 's',
				title: 'S',
				elements: [
					{ $type: 'copy', name: 'copy' },
					{ $type: 'text', name: 'note' },
				],
			},
		],
	});
	const issuesOf = (value: unknown) =>
		empties.submissionSchema(config)['~standard'].validate(value) as { issues?: StandardSchemaV1.Issue[] };

	test("skip the value schema for '' and null only: an empty object is a value its schema decides", () => {
		expect(issuesOf({ copy: '', note: null }).issues).toBeUndefined();
		expect(issuesOf({ copy: {} }).issues?.map(issuePath)).toEqual(['copy']);
		expect(issuesOf({ note: {} }).issues?.map(issuePath)).toEqual(['note']);
	});
});

describe('the value of a choice field', () => {
	const options = createFormEngine({
		elements: [
			SelectElementContract,
			ComboboxElementContract,
			RadioElementContract,
			CheckboxGroupElementContract,
		].map((contract) => ({ ...contract, render: () => null })),
	});
	const schemaOf = (element: Element) =>
		options.submissionSchema(
			options.validateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements: [element] }] }),
		);
	/** The paths of the issues `schema` (the submission schema or its `partial`) reports for `value`, `[]` when it passes. */
	const issuesAt = (schema: { '~standard': { validate: (value: unknown) => unknown } }, value: unknown) =>
		((schema['~standard'].validate(value) as StandardSchemaV1.Result<unknown>).issues ?? []).map(issuePath);
	const plan = [
		{ value: 'a', label: 'A' },
		{ value: 'b', label: 'B', disabled: true },
	];

	test.each([
		{ element: 'select', chosen: (value: string) => value, at: 'plan' },
		{ element: 'combobox', chosen: (value: string) => value, at: 'plan' },
		{ element: 'radio', chosen: (value: string) => value, at: 'plan' },
		{ element: 'checkbox-group', chosen: (value: string) => [value], at: 'plan.0' },
	])('a disabled option is not a valid submitted value, nor an initial one ($element)', ({ element, chosen, at }) => {
		const schema = schemaOf({ $type: element, name: 'plan', options: plan });

		expect(issuesAt(schema, { plan: chosen('b') })).toEqual([at]);
		expect(issuesAt(schema, { plan: chosen('a') })).toEqual([]);
		expect(issuesAt(schema.partial, { plan: chosen('b') })).toEqual(['plan']);
		expect(issuesAt(schema.partial, { plan: chosen('a') })).toEqual([]);
	});

	test('a select whose every option is disabled accepts no option, and only its empty value when optional', () => {
		const schema = schemaOf({
			$type: 'select',
			name: 'plan',
			options: [{ value: 'a', label: 'A', disabled: true }],
		});

		expect(issuesAt(schema, { plan: 'a' })).toEqual(['plan']);
		expect(issuesAt(schema, { plan: '' })).toEqual([]);
		expect(withJsonSchema(schema)['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({
			properties: { plan: { anyOf: expect.arrayContaining([{ not: {} }]) } },
		});
	});

	const tags = [
		{ value: 'a', label: 'A' },
		{ value: 'b', label: 'B' },
	];

	test.each([
		{ $type: 'select', multiple: true },
		{ $type: 'combobox', multiple: true },
		{ $type: 'checkbox-group' },
	])('a repeated value in a multiple option field is refused, and its JSON Schema says so ($$type)', (element) => {
		const schema = schemaOf({ ...element, name: 'tags', options: tags, rules: [{ $type: 'required' }] });

		expect(issuesAt(schema, { tags: ['a', 'a'] })).toEqual(['tags']);
		expect(issuesAt(schema, { tags: ['a', 'b'] })).toEqual([]);
		expect(withJsonSchema(schema)['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({
			properties: { tags: { type: 'array', items: { enum: ['a', 'b'] }, uniqueItems: true } },
		});
	});
});

describe('the bounds of a list', () => {
	const lists = createFormEngine({
		elements: [ArrayElementContract, InputElementContract].map((contract) => ({ ...contract, render: () => null })),
	});
	const schema = lists.submissionSchema(
		lists.validateForm({
			id: 'f',
			steps: [
				{
					id: 's',
					title: 'S',
					elements: [
						{
							$type: 'arrayElements',
							name: 'tags',
							minItems: 2,
							maxItems: 3,
							elements: [{ $type: 'input', name: 'tag' }],
						},
					],
				},
			],
		}),
	);
	const issuesAt = (validate: (value: unknown) => unknown, value: unknown) =>
		((validate(value) as StandardSchemaV1.Result<unknown>).issues ?? []).map(issuePath);

	test('a submitted list holds between minItems and maxItems rows, with the issue at the list', () => {
		const validate = schema['~standard'].validate;

		expect(issuesAt(validate, { tags: ['a'] })).toEqual(['tags']);
		expect(issuesAt(validate, { tags: ['a', 'b', 'c', 'd'] })).toEqual(['tags']);
		expect(issuesAt(validate, { tags: ['a', 'b'] })).toEqual([]);
		expect(issuesAt(validate, { tags: ['a', 'b', 'c'] })).toEqual([]);
	});

	test('partial leaves the row count alone, for a default the form pads or the user trims', () => {
		expect(issuesAt(schema.partial['~standard'].validate, { tags: ['a'] })).toEqual([]);
		expect(issuesAt(schema.partial['~standard'].validate, { tags: ['a', 'b', 'c', 'd'] })).toEqual([]);
	});

	test('its JSON Schema says minItems and maxItems', () => {
		expect(withJsonSchema(schema)['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({
			properties: { tags: { type: 'array', minItems: 2, maxItems: 3 } },
		});
	});

	test('holds a list to its attribute, which a warning rule or a looser rule leaves in place and the strictest blocking rule tightens', () => {
		const schemaWith = (rules: Record<string, unknown>[], bounds: Record<string, number> = { minItems: 3 }) =>
			lists.submissionSchema(
				lists.validateForm({
					id: 'f',
					steps: [
						{
							id: 's',
							title: 'S',
							elements: [
								{
									$type: 'arrayElements',
									name: 'tags',
									...bounds,
									rules,
									elements: [{ $type: 'input', name: 'tag' }],
								},
							],
						},
					],
				}),
			);
		const advised = schemaWith([{ $type: 'minItems', value: 5, severity: 'warning' }]);
		const loosened = schemaWith([{ $type: 'minItems', value: 1 }]);
		const strictest = schemaWith([
			{ $type: 'minItems', value: 2 },
			{ $type: 'minItems', value: 4 },
		]);

		expect(issuesAt(advised['~standard'].validate, { tags: ['a', 'b'] })).toEqual(['tags']);
		expect(issuesAt(advised['~standard'].validate, { tags: ['a', 'b', 'c'] })).toEqual([]);
		expect(withJsonSchema(advised)['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({
			properties: { tags: { minItems: 3 } },
		});
		expect(issuesAt(loosened['~standard'].validate, { tags: ['a', 'b'] })).toEqual(['tags']);
		const capped = (value: number) =>
			schemaWith([{ $type: 'maxItems', value }], { maxItems: 3 })['~standard'].validate;
		expect(issuesAt(capped(5), { tags: ['a', 'b', 'c', 'd'] })).toEqual(['tags']);
		expect(issuesAt(capped(2), { tags: ['a', 'b', 'c'] })).toEqual(['tags']);
		expect(issuesAt(capped(2), { tags: ['a', 'b'] })).toEqual([]);
		expect(issuesAt(strictest['~standard'].validate, { tags: ['a', 'b', 'c'] })).toEqual(['tags']);
		expect(issuesAt(strictest['~standard'].validate, { tags: ['a', 'b', 'c', 'd'] })).toEqual([]);
	});
});

/** The error `createFormEngine` throws for this element, which a test branches on by `code`. */
describe('a checkbox that must be ticked', () => {
	const boxes = createFormEngine({ elements: [{ ...CheckboxElementContract, render: () => null }, text] });
	const raw = {
		id: 'f',
		steps: [
			{
				id: 's',
				title: 'S',
				elements: [
					{ $type: 'checkbox', name: 'accept', rules: [{ $type: 'required' }] },
					{ $type: 'text', name: 'note' },
				],
			},
		],
	};

	test('refuses false from a raw config as from a normalized one, since its registration counts false as no answer', () => {
		for (const config of [raw, boxes.validateForm(raw)]) {
			const result = boxes.submissionSchema(config)['~standard'].validate({ accept: false }) as {
				issues?: StandardSchemaV1.Issue[];
			};
			expect(result.issues?.map(issuePath)).toEqual(['accept']);
		}
	});

	test('writes no const for openapi-3.0, which has none: enum and nullable say the same', () => {
		const schema = withJsonSchema(boxes.submissionSchema(boxes.validateForm(raw)))['~standard'].jsonSchema;
		const openapi = schema.input({ target: 'openapi-3.0' }) as { properties: Record<string, unknown> };
		expect(JSON.stringify(openapi)).not.toContain('"const"');
		expect(openapi.properties.accept).toEqual({
			allOf: [{ type: 'boolean' }, { not: { type: 'boolean', enum: [false] } }],
		});
		expect(openapi.properties.note).toEqual({
			anyOf: [
				{ type: 'string' },
				{ type: 'string', enum: [''] },
				{ type: 'string', nullable: true, enum: [null] },
			],
		});
		const draft = schema.input({ target: 'draft-07' }) as { properties: Record<string, unknown> };
		expect(draft.properties.note).toEqual({ anyOf: [{ type: 'string' }, { const: '' }, { const: null }] });
	});
});

test('a value of another kind at a group reaches the schema as it is, for it to refuse', async () => {
	const config = form([{ $type: 'fieldSet', name: 'group', elements: [{ $type: 'text', name: 'inner' }] }]);
	const container = createFormStateContainer({ config, registry: engine.validations, defaults: {} });
	container.setValue('group', new Date(0));
	const result = await container.submit();
	expect(result.outcome).toBe('passed');
	if (result.outcome !== 'passed') return;
	expect(result.values.group).toBeInstanceOf(Date);
	expect(parse(config, result.values).issues?.map(issuePath)).toEqual(['group']);
});

function buildError(element: unknown): RegistryError {
	try {
		createFormEngine({ elements: [element as never] });
	} catch (error) {
		if (error instanceof RegistryError) return error;
		throw error;
	}
	throw new Error('Expected createFormEngine to throw a RegistryError');
}

describe('createFormEngine', () => {
	const handWritten = (extra: Record<string, unknown>) =>
		({
			$type: 'hand',
			kind: 'input',
			schema: z.extend(BaseFieldSchema, { $type: z.literal('hand') }),
			metadata: { name: 'Hand', category: 'input' },
			render: () => null,
			...extra,
		}) as never;

	test('rejects an input registration that declares no value, naming its $type', () => {
		expect(buildError(handWritten({}))).toMatchObject({
			code: 'invalid-declaration',
			kind: 'Element',
			$type: 'hand',
			message: expect.stringMatching(/Element 'hand' is an input that declares no value/),
		});
	});

	test('a container kind is no container: it needs childPaths beside it', () => {
		expect(buildError(handWritten({ containerKind: 'object' }))).toMatchObject({
			code: 'invalid-child-paths',
			kind: 'Element',
			$type: 'hand',
			message: expect.stringMatching(/Element 'hand' sets containerKind without childPaths/),
		});
	});

	test('a schema that is not Zod is a container by its childPaths, with no value', () => {
		const opaque: StandardSchemaV1 = {
			'~standard': { version: 1, vendor: 'test', validate: (value) => ({ value }) },
		};
		expect(() =>
			createFormEngine({
				elements: [handWritten({ schema: opaque, childPaths: [{ keys: ['elements'], list: true }] })],
			}),
		).not.toThrow();
		expect(() => createFormEngine({ elements: [handWritten({ schema: opaque })] })).toThrow(
			/Element 'hand' is an input that declares no value/,
		);
	});

	test('an input without a value is rejected whatever its metadata says, and a static element is accepted whatever its metadata says', () => {
		const category = (value: string) => ({ metadata: { name: 'Hand', category: value } });
		expect(() => createFormEngine({ elements: [handWritten(category('content'))] })).toThrow(
			/Element 'hand' is an input that declares no value/,
		);
		expect(() =>
			createFormEngine({ elements: [handWritten({ ...category('input'), kind: 'static' })] }),
		).not.toThrow();
		const labelled = defineStatic({
			$type: 'labelled',
			schema: z.extend(BaseFieldSchema, { $type: z.literal('labelled') }),
			metadata: { name: 'Labelled', category: 'input' },
			render: () => null,
		});
		expect(() => createFormEngine({ elements: [labelled] })).not.toThrow();
	});

	test('a registration written by hand states its kind, and the helpers set it', () => {
		const unstated = { ...(handWritten({}) as object), kind: undefined } as never;
		expect(buildError(unstated)).toMatchObject({
			code: 'invalid-declaration',
			kind: 'Element',
			$type: 'hand',
			message: expect.stringMatching(/Element 'hand' states no kind.*defineInput.*defineStatic/),
		});
		expect(note.kind).toBe('static');
		expect(fieldSet.kind).toBe('input');
	});

	test('accepts an input that declares its value, a container with elements and a static element', () => {
		expect(() => createFormEngine({ elements: [handWritten({ value: () => z.string() })] })).not.toThrow();
		expect(() => createFormEngine({ elements: [fieldSet] })).not.toThrow();
		expect(() => createFormEngine({ elements: [note] })).not.toThrow();
	});
});

describe('withJsonSchema', () => {
	const config = form([{ $type: 'text', name: 'name' } as never]);

	test('a submission schema has no JSON Schema until the entry adds it', () => {
		expect('jsonSchema' in engine.submissionSchema(config)['~standard']).toBe(false);
	});

	test('adds the JSON Schema and keeps validating and the partial schema as they were', () => {
		const plain = engine.submissionSchema(config);
		const exported = withJsonSchema(plain);
		expect(exported['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({
			type: 'object',
			properties: { name: expect.anything() },
		});
		expect(exported['~standard'].validate({ name: 'a' })).toEqual(plain['~standard'].validate({ name: 'a' }));
		expect(exported.partial).toBe(plain.partial);
	});

	test('is the same schema on a second call', () => {
		const plain = engine.submissionSchema(config);
		expect(withJsonSchema(plain)).toBe(withJsonSchema(plain));
	});

	test('is idempotent: the result of withJsonSchema is its own result', () => {
		const exported = withJsonSchema(engine.submissionSchema(config));
		expect(withJsonSchema(exported)).toBe(exported);
	});

	test('refuses a schema that engine.submissionSchema did not make', () => {
		expect(() =>
			withJsonSchema({ '~standard': { version: 1, vendor: 'x', validate: () => ({ value: 1 }) } } as never),
		).toThrow(/engine\.submissionSchema/);
	});
});
