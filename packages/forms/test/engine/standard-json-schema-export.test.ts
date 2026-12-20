import { type } from 'arktype';
import * as v from 'valibot';
import * as classic from 'zod';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
import { RegistryError } from '@schema-engine/registry';
import { createFormEngine } from '@/engine/create-form-engine';
import { logger } from '@/lib/logger';
import { defineFormRecipe, defineRecipeSpec } from '@/recipes';
import type { ValidationRegistration } from '@/schemas/validation';
import { anyValue } from '../lib/any-value';
import { compileCollectionEntry, compileDocument } from '../lib/compile-json-schema';
import {
	describeRecipe,
	generateActionConfigSchema,
	generateFormConfigSchema,
	generateJSONSchemaCollection,
} from '@/json-schema';

type JSONSchema = Record<string, unknown>;

/**
 * A Standard Schema written by hand that accepts any value and exports the JSON Schema it is given, per `io`.
 * The `target` the export asks for is recorded, so a test sees what the converter passed.
 */
function exporting(
	input: JSONSchema,
	output: JSONSchema = input,
	targets: string[] = [],
): StandardSchemaV1 & StandardJSONSchemaV1 {
	return {
		'~standard': {
			version: 1,
			vendor: 'schema-engine-test',
			validate: (value: unknown) => ({ value }),
			jsonSchema: {
				input: (options) => {
					targets.push(options.target);
					return input;
				},
				output: (options) => {
					targets.push(options.target);
					return output;
				},
			},
		},
	};
}

/** The same schema without the JSON Schema half. */
function validating(): StandardSchemaV1 {
	return {
		'~standard': { version: 1, vendor: 'schema-engine-test', validate: (value: unknown) => ({ value }) },
	};
}

const widgetInput = { type: 'object', title: 'Widget input', properties: { $type: { const: 'widget' } } };
const widgetOutput = { type: 'object', title: 'Widget output', properties: { $type: { const: 'widget' } } };
const pingInput = { type: 'object', title: 'Ping input', properties: { $type: { const: 'ping' } } };
const pingOutput = { type: 'object', title: 'Ping output', properties: { $type: { const: 'ping' } } };
const evenRule = { type: 'object', title: 'Even rule', properties: { $type: { const: 'even' } } };
const shellInput = { type: 'object', title: 'Shell input', properties: { accent: { type: 'string' } } };
const shellOutput = { type: 'object', title: 'Shell output', properties: { accent: { type: 'string' } } };

const targets: string[] = [];

const engine = createFormEngine({
	elements: [
		{
			$type: 'widget',
			kind: 'input',
			value: anyValue,
			schema: exporting(widgetInput, widgetOutput, targets),
			metadata: { name: 'Widget', category: 'input' },
			render: () => null,
		},
	],
	actions: [
		{
			$type: 'ping',
			schema: exporting(pingInput, pingOutput),
			metadata: { name: 'Ping', description: 'Ping an endpoint' },
			execute: async () => ({ status: 'success' }),
		},
	],
	validations: [
		{
			$type: 'even',
			schema: exporting(evenRule),
			metadata: { name: 'Even' },
			category: 'number',
			handler: () => z.number(),
		} as ValidationRegistration,
	],
	recipes: [
		defineFormRecipe(
			defineRecipeSpec({
				$type: 'brand',
				kind: 'single-step',
				metadata: { name: 'Brand', description: 'A recipe whose shell slot exports itself' },
				slotSchemas: {
					shell: exporting(shellInput, shellOutput),
					header: z.object({ title: z.optional(z.string()) }),
				},
			}),
			{},
		),
	],
});

type Collection = { schemas: Record<string, JSONSchema> };
const collection = (options?: Parameters<typeof generateJSONSchemaCollection>[1]) =>
	generateJSONSchemaCollection(engine, options) as unknown as Collection;

/** An entry of the collection without the `$id` and `$schema` the collection gives every entry. */
function entry(schemas: Collection['schemas'], id: string): JSONSchema {
	const { $id: _id, $schema: _schema, ...rest } = schemas[id]!;
	return rest;
}

/** The definitions of a document, or of a collection entry, under the keyword its target writes. */
const definitionsOf = (written: JSONSchema) => (written.$defs ?? written.definitions) as Record<string, JSONSchema>;

describe('a schema that provides Standard JSON Schema is exported as exactly what it returns', () => {
	test('an element', () => {
		expect(entry(collection().schemas, 'element:widget')).toEqual(widgetInput);
	});

	test('an action, in the collection and as its own document, which adds the catalog annotations it lacks', () => {
		const written = entry(collection().schemas, 'action:ping');
		expect(definitionsOf(written)['action-arguments']).toEqual(pingInput);
		expect(written).not.toHaveProperty('componentType');
		expect(written.properties).toMatchObject({
			$type: { $ref: '#/$defs/action-arguments/properties/%24type' },
			id: { type: 'string' },
		});

		const document = generateActionConfigSchema(engine, 'ping') as unknown as { $defs: Record<string, JSONSchema> };
		expect(document.$defs['action:ping.action-arguments']).toEqual(pingInput);
		expect(document.$defs['action:ping']).toMatchObject({
			description: 'Ping an endpoint',
			componentType: 'action',
		});
	});

	test('a validation rule, as a member of the rule union the elements refer to', () => {
		expect(entry(collection().schemas, 'validation-rule').anyOf).toContainEqual(evenRule);
	});

	test('a recipe slot, beside a Zod slot of the same recipe', () => {
		const view = describeRecipe(engine, 'brand').viewSchema as {
			$defs: Record<string, { properties: JSONSchema }>;
		};
		const { shell, header } = view.$defs['recipe:brand']!.properties;
		expect(shell).toEqual({ ...shellInput, default: {} });
		expect(Object.keys((header as { properties: JSONSchema }).properties).toSorted()).toEqual([
			'appearance',
			'title',
		]);
	});

	test('uses the output side for io output, and passes the target the export asks for', () => {
		targets.length = 0;
		expect(entry(collection({ io: 'output' }).schemas, 'element:widget')).toEqual(widgetOutput);
		const document = generateActionConfigSchema(engine, 'ping', { io: 'output' }) as unknown as {
			$defs: Record<string, JSONSchema>;
		};
		expect(document.$defs['action:ping.action-arguments']).toEqual(pingOutput);
		collection({ target: 'draft-07' });
		collection({ target: 'draft-04' });
		expect(targets).toEqual(['draft-2020-12', 'draft-07', 'draft-04']);
	});

	test('an ArkType type, which is a function', () => {
		const note = type({ $type: "'note'", id: 'string', name: type('string').default('untitled') });
		const { $schema: _schema, ...own } = note['~standard'].jsonSchema.input({ target: 'draft-2020-12' });
		const arktype = createFormEngine({
			elements: [
				{
					$type: 'note',
					kind: 'input',
					value: anyValue,
					schema: note,
					metadata: { name: 'Note', category: 'input' },
					render: () => null,
				},
			],
		});
		expect(entry((generateJSONSchemaCollection(arktype) as unknown as Collection).schemas, 'element:note')).toEqual(
			own,
		);
	});

	test('does not change the object the schema returned', () => {
		const returned = { type: 'object', properties: {} };
		const once = createFormEngine({
			elements: [
				{
					$type: 'once',
					kind: 'input',
					value: anyValue,
					schema: exporting(returned),
					metadata: { name: 'Once', category: 'input' },
					render: () => null,
				},
			],
		});
		generateJSONSchemaCollection(once);
		expect(returned).toEqual({ type: 'object', properties: {} });
	});
});

describe('a schema the export cannot read is listed as an open object', () => {
	const open = createFormEngine({
		elements: [
			{
				$type: 'widget',
				kind: 'input',
				value: anyValue,
				schema: validating(),
				metadata: { name: 'Widget', category: 'input' },
				render: () => null,
			},
			{
				$type: 'note',
				kind: 'input',
				value: anyValue,
				schema: v.object({ $type: v.literal('note') }),
				metadata: { name: 'Note', category: 'input' },
				render: () => null,
			},
		],
		actions: [
			{
				$type: 'ping',
				schema: v.object({ $type: v.literal('ping') }),
				metadata: { name: 'Ping' },
				execute: async () => ({ status: 'success' }),
			},
		],
		validations: [
			{
				$type: 'even',
				schema: v.object({ $type: v.literal('even') }),
				metadata: { name: 'Even' },
				category: 'number',
				handler: () => z.number(),
			} as ValidationRegistration,
		],
	});

	test('a Valibot or hand-written element, action and rule are listed by their $type', () => {
		const config = JSON.stringify(generateFormConfigSchema(open));
		expect(config).toContain('"const":"widget"');
		expect(config).toContain('"const":"note"');
		expect(config).toContain('"const":"ping"');
		const rules = generateJSONSchemaCollection(open).schemas as unknown as Record<string, unknown>;
		expect(JSON.stringify(rules['validation-rule'])).toContain('"const":"even"');
	});

	test('an element and an action are a definition of the document and an entry of the collection', () => {
		const document = generateFormConfigSchema(open) as unknown as { $defs: Record<string, JSONSchema> };
		const entries = generateJSONSchemaCollection(open).schemas as unknown as Record<string, JSONSchema>;

		for (const id of ['element:widget', 'element:note', 'action:ping']) {
			expect(document.$defs[id]).toBeDefined();
			expect(entries[id]).toBeDefined();
		}
		expect(document.$defs['action:ping']).toMatchObject({ properties: { $type: { const: 'ping' } } });
	});

	test('an action is referred to by its definition in the form config, not listed inline', () => {
		const document = generateFormConfigSchema(open) as unknown as { properties: { actions: unknown } };
		const actions = JSON.stringify(document.properties.actions);

		expect(actions).toContain('#/$defs/action:ping');
		expect(actions).not.toContain('"const"');
	});

	test('an open action requires an id and allows enabled and triggers, like every Zod action', () => {
		const document = generateActionConfigSchema(open, 'ping') as unknown as { $defs: Record<string, JSONSchema> };
		const ping = document.$defs['action:ping']!;

		expect(ping.required).toEqual(expect.arrayContaining(['id', '$type']));
		expect(Object.keys(ping.properties as object)).toEqual(expect.arrayContaining(['id', 'enabled', 'triggers']));
	});

	test('an open action has an action config schema by its $type, as one that exports itself has', () => {
		const document = generateActionConfigSchema(open, 'ping') as unknown as { $defs: Record<string, JSONSchema> };

		expect(document.$defs['action:ping']).toMatchObject({ properties: { $type: { const: 'ping' } } });
	});
});

describe('a Zod schema keeps the Zod converter, though classic Zod also provides Standard JSON Schema', () => {
	test('closes the appearance of a classic Zod element, which the schema alone does not', () => {
		const engineWithClassic = createFormEngine({
			elements: [
				{
					$type: 'classic',
					kind: 'input',
					value: anyValue,
					schema: classic.object({ $type: classic.literal('classic'), label: classic.string() }),
					metadata: { name: 'Classic', category: 'input' },
					render: () => null,
				},
			],
		});
		const exported = generateJSONSchemaCollection(engineWithClassic).schemas as unknown as Record<
			string,
			{ properties: Record<string, JSONSchema> }
		>;
		expect(exported['element:classic']!.properties.appearance).toMatchObject({ type: 'object' });
	});
});

/** The schema a local JSON Pointer `$ref` (`#/a/b`) points at in a document. */
function resolve(document: unknown, ref: string): JSONSchema {
	expect(ref.startsWith('#/')).toBe(true);
	const target = ref
		.slice(2)
		.split('/')
		.map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'))
		.reduce<unknown>((node, segment) => (node as Record<string, unknown> | undefined)?.[segment], document);
	expect(target).toBeTypeOf('object');
	return target as JSONSchema;
}

/** A recursive schema as ArkType writes one: `$schema`, a root `$ref` and its `$defs`. */
const tree = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	$ref: '#/$defs/node',
	$defs: {
		node: {
			type: 'object',
			properties: { $type: { const: 'tree' }, children: { type: 'array', items: { $ref: '#/$defs/node' } } },
		},
	},
};

describe('a schema that exports itself is embedded so its own references still resolve', () => {
	const recursive = createFormEngine({
		elements: [
			{
				$type: 'tree',
				kind: 'input',
				value: anyValue,
				schema: exporting(tree),
				metadata: { name: 'Tree', category: 'input' },
				render: () => null,
			},
			{
				$type: 'ruled',
				kind: 'input',
				value: anyValue,
				schema: z.object({ $type: z.literal('ruled'), rules: z.optional(z.array(z.looseObject({}))) }),
				metadata: { name: 'Ruled', category: 'input' },
				render: () => null,
			},
		],
		validations: [
			{
				$type: 'tree',
				schema: exporting(tree),
				metadata: { name: 'Tree rule' },
				category: 'string',
				handler: () => z.string(),
			} as ValidationRegistration,
		],
	});

	test('drops $schema, since the document declares the dialect', () => {
		const flat = createFormEngine({
			elements: [
				{
					$type: 'flat',
					kind: 'input',
					value: anyValue,
					schema: exporting({ $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object' }),
					metadata: { name: 'Flat', category: 'input' },
					render: () => null,
				},
			],
		});
		const config = JSON.stringify(generateFormConfigSchema(flat));
		expect(config.match(/"\$schema"/g)).toHaveLength(1);
	});

	test('in a document, hoists it into the definitions and points its references there', () => {
		const document = generateFormConfigSchema(recursive) as JSONSchema & { $defs: Record<string, JSONSchema> };
		const member = (document.$defs['validation-rule']!.anyOf as JSONSchema[]).find((rule) => '$ref' in rule)!;
		const hoisted = resolve(document, member.$ref as string);
		expect(hoisted).not.toHaveProperty('$schema');
		const node = resolve(document, hoisted.$ref as string);
		const items = (node.properties as { children: { items: { $ref: string } } }).children.items;
		expect(resolve(document, items.$ref)).toBe(node);
		expect(node.properties).toMatchObject({ $type: { const: 'tree' } });
	});

	test('in a collection, writes it as an entry of its own, referred to by its URI', () => {
		const { schemas } = generateJSONSchemaCollection(recursive) as unknown as Collection;
		const member = (schemas['validation-rule']!.anyOf as JSONSchema[]).find((rule) => '$ref' in rule)!;
		const id = (member.$ref as string).replace('#/definitions/', '');
		const { $id, $schema, ...own } = schemas[id]!;
		expect($id).toBe(member.$ref);
		expect($schema).toBe(tree.$schema);
		expect(own).toEqual({ $ref: tree.$ref, $defs: tree.$defs });
	});

	test('in a collection, an entry that is the schema itself keeps its references as they are', () => {
		const { schemas } = generateJSONSchemaCollection(recursive) as unknown as Collection;
		expect(entry(schemas, 'element:tree')).toEqual({ $ref: tree.$ref, $defs: tree.$defs });
	});
});

/** The keywords whose value is data, so nothing inside it is a reference or an anchor. */
const DATA_KEYS = new Set(['const', 'enum', 'default', 'examples']);

/** Whether a schema is the root of a resource of its own: it sets an `$id` that is not a draft-07 fragment anchor. */
const startsResource = (node: JSONSchema): boolean => typeof node.$id === 'string' && !node.$id.startsWith('#');

/** Every local `$ref` of a document with the resource it sits in, which is what the reference is resolved against. */
function localRefs(document: JSONSchema): { ref: string; resource: JSONSchema }[] {
	const found: { ref: string; resource: JSONSchema }[] = [];
	const visit = (node: unknown, resource: JSONSchema): void => {
		if (Array.isArray(node)) return node.forEach((item) => visit(item, resource));
		if (typeof node !== 'object' || node === null) return;
		const schema = node as JSONSchema;
		const scope = node !== document && startsResource(schema) ? schema : resource;
		if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#'))
			found.push({ ref: schema.$ref, resource: scope });
		for (const [key, value] of Object.entries(schema)) if (!DATA_KEYS.has(key)) visit(value, scope);
	};
	visit(document, document);
	return found;
}

/** The anchors a resource declares (`$anchor`, `$dynamicAnchor`, a draft-07 `$id: '#name'`), without nested resources. */
function anchorsOf(resource: JSONSchema): Map<string, JSONSchema[]> {
	const found = new Map<string, JSONSchema[]>();
	const visit = (node: unknown): void => {
		if (Array.isArray(node)) return node.forEach(visit);
		if (typeof node !== 'object' || node === null) return;
		const schema = node as JSONSchema;
		if (node !== resource && startsResource(schema)) return;
		const fragment = typeof schema.$id === 'string' && schema.$id.startsWith('#') ? schema.$id.slice(1) : undefined;
		for (const name of [schema.$anchor, schema.$dynamicAnchor, fragment]) {
			if (typeof name === 'string') found.set(name, [...(found.get(name) ?? []), schema]);
		}
		for (const [key, value] of Object.entries(schema)) if (!DATA_KEYS.has(key)) visit(value);
	};
	visit(resource);
	return found;
}

/** What a local `$ref` points at within the resource it sits in: a JSON Pointer from its root, or an anchor of it. */
function resolveLocal(resource: JSONSchema, ref: string): JSONSchema | undefined {
	if (ref.startsWith('#/') || ref === '#') {
		const target = ref
			.slice(1)
			.split('/')
			.filter((segment) => segment !== '')
			.map((segment) => decodeURIComponent(segment).replaceAll('~1', '/').replaceAll('~0', '~'))
			.reduce<unknown>((node, segment) => (node as Record<string, unknown> | undefined)?.[segment], resource);
		return typeof target === 'object' && target !== null ? (target as JSONSchema) : undefined;
	}
	return anchorsOf(resource).get(ref.slice(1))?.[0];
}

/** The local references of a document that point at nothing, and the anchors a resource of it declares twice. */
function brokenLinks(document: JSONSchema): string[] {
	const broken = localRefs(document)
		.filter(({ ref, resource }) => resolveLocal(resource, ref) === undefined)
		.map(({ ref }) => `unresolved ${ref}`);
	const resources: JSONSchema[] = [document];
	const collect = (node: unknown): void => {
		if (Array.isArray(node)) return node.forEach(collect);
		if (typeof node !== 'object' || node === null) return;
		if (node !== document && startsResource(node as JSONSchema)) resources.push(node as JSONSchema);
		for (const [key, value] of Object.entries(node)) if (!DATA_KEYS.has(key)) collect(value);
	};
	collect(document);
	for (const resource of resources) {
		for (const [name, declarations] of anchorsOf(resource)) {
			if (declarations.length > 1) broken.push(`duplicate anchor ${name}`);
		}
	}
	return broken;
}

describe('a schema that exports itself keeps its references inside the resource they belong to', () => {
	const actionOf = (schema: JSONSchema, $type = 'nested') =>
		createFormEngine({
			actions: [
				{
					$type,
					schema: exporting(schema),
					metadata: { name: $type, description: $type },
					execute: async () => ({ status: 'success' as const }),
				},
			],
		});

	test('a nested resource with its own $id is not rewritten, so its references resolve inside it', () => {
		const child = {
			$id: 'https://example.test/child',
			$defs: { value: { type: 'string' } },
			type: 'object',
			properties: { name: { $ref: '#/$defs/value' } },
		};
		const document = generateActionConfigSchema(
			actionOf({
				type: 'object',
				properties: { child: { $ref: '#/$defs/child' } },
				$defs: { child },
			}),
			'nested',
		) as unknown as { $defs: Record<string, JSONSchema> };
		const definition = document.$defs['action:nested']!;
		const nested = document.$defs['action:nested.child']!;
		const moved = document.$defs['action:nested.action-arguments']!;
		expect((moved.properties as Record<string, JSONSchema>).child).toEqual({ $ref: '#/$defs/action:nested.child' });
		expect(definition).not.toHaveProperty('$defs');
		expect((nested.properties as Record<string, JSONSchema>).name).toEqual({ $ref: '#/$defs/value' });
		expect(brokenLinks(document)).toEqual([]);
	});

	test('a nested resource keeps its anchors, since they belong to it', () => {
		const child = {
			$id: 'https://example.test/child',
			$anchor: 'node',
			type: 'object',
			properties: { next: { $ref: '#node' } },
		};
		const document = generateActionConfigSchema(
			actionOf({
				type: 'object',
				properties: { child: { $ref: '#/$defs/child' } },
				$defs: { child },
			}),
			'nested',
		) as unknown as { $defs: Record<string, JSONSchema> };
		const nested = document.$defs['action:nested.child']!;
		expect(nested.$anchor).toBe('node');
		expect((nested.properties as Record<string, JSONSchema>).next).toEqual({ $ref: '#node' });
		expect(brokenLinks(document)).toEqual([]);
	});

	const tag = (name: string) => ({ $type: { const: name } });
	const anchored = {
		'on the root, in draft-2020-12': {
			target: 'draft-2020-12' as const,
			schema: (name: string) => ({
				$anchor: 'node',
				type: 'object',
				properties: { ...tag(name), next: { $ref: '#node' } },
			}),
			anchored: (moved: JSONSchema) => moved,
		},
		'in a definition, in draft-2020-12': {
			target: 'draft-2020-12' as const,
			schema: (name: string) => ({
				type: 'object',
				properties: { ...tag(name), next: { $ref: '#node' } },
				$defs: { body: { $anchor: 'node', type: 'string' } },
			}),
			anchored: (_moved: JSONSchema, definitions: Record<string, JSONSchema>, $type: string) =>
				definitions[`action:${$type}.body`],
		},
		'on the root, as a draft-07 fragment $id': {
			target: 'draft-07' as const,
			schema: (name: string) => ({
				$id: '#node',
				type: 'object',
				properties: { ...tag(name), next: { $ref: '#node' } },
			}),
			anchored: (moved: JSONSchema) => moved,
		},
	};

	test.each(Object.entries(anchored))('two schemas that declare the same anchor, %s, get one each', (_name, kind) => {
		const twins = createFormEngine({
			actions: ['first', 'second'].map(($type) => ({
				$type,
				schema: exporting(kind.schema($type)),
				metadata: { name: $type, description: $type },
				execute: async () => ({ status: 'success' as const }),
			})),
		});
		const document = generateFormConfigSchema(twins, { target: kind.target }) as unknown as JSONSchema;
		expect(brokenLinks(document)).toEqual([]);
		const definitions = definitionsOf(document);
		for (const $type of ['first', 'second']) {
			const moved = definitions[`action:${$type}.action-arguments`]!;
			const next = (moved.properties as Record<string, JSONSchema>).next!;
			expect(moved.properties).toMatchObject(tag($type));
			expect(resolveLocal(document, next.$ref as string)).toBe(kind.anchored(moved, definitions, $type));
		}
	});
});

describe('two elements whose ids joined with their anchors would match', () => {
	const anchored = (anchor: string, kind: string) => ({
		type: 'object',
		properties: { $type: { const: kind }, here: { $anchor: anchor, type: 'string' }, next: { $ref: `#${anchor}` } },
	});
	const twins = createFormEngine({
		elements: [
			['a', 'b-c'],
			['a-b', 'c'],
		].map(([$type, anchor]) => ({
			$type: $type!,
			kind: 'input' as const,
			value: anyValue,
			schema: exporting(anchored(anchor!, $type!)),
			metadata: { name: $type!, category: 'input' },
			render: () => null,
		})),
	});

	test('the document writes one anchor each, and every reference resolves to its own', () => {
		const document = generateFormConfigSchema(twins) as unknown as { $defs: Record<string, JSONSchema> };

		expect(brokenLinks(document)).toEqual([]);
		const declared = ['a', 'a-b'].map((id) => {
			const { here, next } = (document.$defs[`element:${id}`]!.properties ?? {}) as Record<string, JSONSchema>;
			const anchor = here!.$anchor as string;
			expect(next!.$ref).toBe(`#${anchor}`);
			return anchor;
		});
		expect(new Set(declared).size).toBe(2);
	});

	test('the collection keeps each anchor in the entry that declares it', () => {
		const { schemas } = generateJSONSchemaCollection(twins) as unknown as Collection;

		for (const [id, anchor] of [
			['a', 'b-c'],
			['a-b', 'c'],
		] as const) {
			const written = schemas[`element:${id}`]!;
			expect(brokenLinks(written)).toEqual([]);
			expect(written.properties).toMatchObject({ here: { $anchor: anchor }, next: { $ref: `#${anchor}` } });
		}
	});
});

describe('a draft-07 schema whose root $id is a fragment, hoisted into a collection', () => {
	const rule = (name: string): JSONSchema => ({
		$id: '#node',
		$ref: '#/definitions/body',
		definitions: {
			body: { type: 'object', properties: { $type: { const: name }, next: { $ref: '#node' } } },
		},
	});
	const twins = createFormEngine({
		validations: ['first', 'second'].map(
			($type) =>
				({
					$type,
					schema: exporting(rule($type)),
					metadata: { name: $type },
					category: 'string',
					handler: () => z.string(),
				}) as ValidationRegistration,
		),
	});
	const { schemas } = generateJSONSchemaCollection(twins, {
		target: 'draft-07',
		uri: (id) => `https://example.test/${id}`,
	}) as unknown as Collection;
	const references = (schemas['validation-rule']!.anyOf as JSONSchema[]).flatMap((member) =>
		typeof member.$ref === 'string' ? [member.$ref] : [],
	);

	const entryOf = (reference: string): JSONSchema => schemas[reference.replace('https://example.test/', '')]!;

	test('refers to each entry by its assigned URI, and each entry has that URI as its $id', () => {
		expect([...references].sort()).toEqual(['https://example.test/embedded-1', 'https://example.test/embedded-2']);
		for (const reference of references) expect(entryOf(reference).$id).toBe(reference);
	});

	test('keeps the references inside each entry resolving, and its body its own', () => {
		const bodies = references.map((reference) => {
			const written = entryOf(reference);
			expect(brokenLinks(written)).toEqual([]);
			const body = resolveLocal(written, written.$ref as string)!;
			const next = (body.properties as Record<string, JSONSchema>).next!;
			expect(resolveLocal(written, next.$ref as string)).toBe(written);
			return body.properties;
		});
		expect(bodies).toContainEqual(expect.objectContaining({ $type: { const: 'first' } }));
		expect(bodies).toContainEqual(expect.objectContaining({ $type: { const: 'second' } }));
	});
});

describe('a schema whose converter throws for a target is listed by its shape', () => {
	test('the export still succeeds, and warns with the vendor and target', () => {
		const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
		const unsupported: StandardSchemaV1 & StandardJSONSchemaV1 = {
			'~standard': {
				version: 1,
				vendor: 'strict-lib',
				validate: (value: unknown) => ({ value }),
				jsonSchema: {
					input: (options) => {
						if (options.target !== 'draft-2020-12') throw new Error('unsupported');
						return { type: 'object', title: 'Exact' };
					},
					output: () => ({}),
				},
			},
		};
		const strict = createFormEngine({
			elements: [
				{
					$type: 'strict',
					kind: 'input',
					value: anyValue,
					schema: unsupported,
					metadata: { name: 'Strict', category: 'input' },
					render: () => null,
				},
			],
			actions: [
				{
					$type: 'strict-action',
					schema: unsupported,
					metadata: { name: 'Strict action' },
					execute: async () => ({ status: 'success' }),
				},
			],
		});
		const { schemas } = generateJSONSchemaCollection(strict, { target: 'openapi-3.0' }) as unknown as Collection;
		expect(schemas['element:strict']).toMatchObject({
			type: 'object',
			properties: { $type: { enum: ['strict'] }, appearance: { type: 'object' } },
		});
		expect(schemas['action:strict-action']).toMatchObject({ properties: { $type: { enum: ['strict-action'] } } });
		expect(warn).toHaveBeenCalledWith(expect.stringMatching(/'strict-lib'.*'openapi-3\.0'/), expect.anything());
		expect(
			entry((generateJSONSchemaCollection(strict) as unknown as Collection).schemas, 'element:strict'),
		).toEqual({ type: 'object', title: 'Exact' });
		warn.mockRestore();
	});
});

describe('two registrations that share one schema object', () => {
	test('each keeps its own entry and catalog annotations', () => {
		const shared = exporting({ type: 'object' });
		const twins = createFormEngine({
			actions: ['one', 'two'].map(($type) => ({
				$type,
				schema: shared,
				metadata: { name: $type, description: `Action ${$type}` },
				execute: async () => ({ status: 'success' as const }),
			})),
		});
		const { schemas } = generateJSONSchemaCollection(twins) as unknown as Collection;
		expect(entry(schemas, 'action:one')).toMatchObject({ type: 'object', properties: { $type: { const: 'one' } } });
		expect(entry(schemas, 'action:two')).toMatchObject({ type: 'object', properties: { $type: { const: 'two' } } });
		for (const $type of ['one', 'two']) {
			const document = generateActionConfigSchema(twins, $type) as { $defs: Record<string, JSONSchema> };
			expect(document.$defs[`action:${$type}`]).toMatchObject({ description: `Action ${$type}` });
		}
	});
});

/** What a call throws, so the test can read the error's code and details. */
function thrown(run: () => unknown): unknown {
	try {
		run();
	} catch (error) {
		return error;
	}
	throw new Error('Expected the export to throw');
}

const actionUri = (id: string) => `https://example.test/schemas/${id}.json`;

describe('an action that exports itself carries the envelope the engine owns', () => {
	const closed = {
		type: 'object',
		properties: { url: { type: 'string' } },
		required: ['url'],
		additionalProperties: false,
	};
	const custom = createFormEngine({
		actions: [
			{
				$type: 'custom',
				schema: exporting(closed),
				metadata: { name: 'Custom' },
				execute: async () => ({ status: 'success' as const }),
			},
		],
	});
	const authored = {
		id: 'save',
		$type: 'custom',
		url: '/save',
		enabled: true,
		triggers: ['form_submit', { trigger: 'form_change', debounce: 300 }],
	};

	test('as its own document', () => {
		const document = generateActionConfigSchema(custom, 'custom') as unknown as {
			$defs: Record<string, JSONSchema>;
		};

		expect(compileDocument(document)(authored)).toBe(true);
		expect(compileDocument(document)({ ...authored, id: '' })).toBe(false);
		expect(compileDocument(document)({ ...authored, triggers: [{ trigger: 'form_submit', debounce: 300 }] })).toBe(
			false,
		);
		expect(compileDocument(document)({ ...authored, extra: 1 })).toBe(false);
	});

	test.each([
		[{ trigger: 'field_commit', fields: ['contacts.*.email'], validity: 'valid', debounce: 300 }, true],
		[{ trigger: 'field_commit', validity: 'invalid' }, true],
		[{ trigger: 'field_focus', fields: ['name'] }, true],
		[{ trigger: 'form_change', fields: ['name'], debounce: 300 }, true],
		[{ trigger: 'field_commit', validity: 'maybe' }, false],
		[{ trigger: 'field_focus', validity: 'valid' }, false],
		[{ trigger: 'field_commit', fields: [] }, false],
		[{ trigger: 'field_commit', fields: ['a..b'] }, false],
		[{ trigger: 'form_submit', fields: ['name'] }, false],
	])('the field options of %j are accepted: %s, as validateForm judges them', (item, accepted) => {
		const document = generateActionConfigSchema(custom, 'custom') as unknown as {
			$defs: Record<string, JSONSchema>;
		};

		expect(compileDocument(document)({ ...authored, triggers: [item] })).toBe(accepted);
	});

	test('as an entry of the collection', () => {
		const written = generateJSONSchemaCollection(custom, { uri: actionUri }) as unknown as {
			schemas: Record<string, JSONSchema>;
		};
		const accepts = compileCollectionEntry(written as never, actionUri('action:custom'));

		expect(accepts(authored)).toBe(true);
		expect(accepts({ ...authored, extra: 1 })).toBe(false);
	});
});

describe('an action that exports itself has an object for its root, which moves under the envelope', () => {
	type Target = 'draft-2020-12' | 'draft-07';
	const drafts: readonly Target[] = ['draft-2020-12', 'draft-07'];
	const defsKey = (target: Target) => (target === 'draft-2020-12' ? '$defs' : 'definitions');

	/** An action whose schema is `build(target, io)`, which is what its converter writes for that conversion. */
	function actionWriting(build: (target: Target, io: 'input' | 'output') => JSONSchema) {
		const schema: StandardSchemaV1 & StandardJSONSchemaV1 = {
			'~standard': {
				version: 1,
				vendor: 'schema-engine-test',
				validate: (value: unknown) => ({ value }),
				jsonSchema: {
					input: ({ target }) => build(target as Target, 'input'),
					output: ({ target }) => build(target as Target, 'output'),
				},
			},
		};
		return createFormEngine({
			actions: [
				{
					$type: 'custom',
					schema,
					metadata: { name: 'Custom' },
					execute: async () => ({ status: 'success' as const }),
				},
			],
		});
	}

	/** What each export path accepts for one instance: the form's document, the collection entry and the action's own document. */
	function acceptors(
		built: ReturnType<typeof actionWriting>,
		target: Target,
		io: 'input' | 'output' = 'input',
	): Array<(instance: unknown) => boolean> {
		const own = generateActionConfigSchema(built, 'custom', { target, io }) as unknown as Parameters<
			typeof compileDocument
		>[0];
		const written = generateJSONSchemaCollection(built, { target, io, uri: actionUri }) as unknown as {
			schemas: Record<string, Parameters<typeof compileDocument>[0]>;
		};
		return [
			compileDocument(own, target),
			compileCollectionEntry(written, actionUri('action:custom'), target),
			compileFormActions(built, target, io),
		];
	}

	/** The acceptor of an action entry listed in a form config's `actions`. */
	function compileFormActions(
		built: ReturnType<typeof actionWriting>,
		target: Target,
		io: 'input' | 'output',
	): (instance: unknown) => boolean {
		const form = generateFormConfigSchema(built, { target, io }) as unknown as Parameters<
			typeof compileDocument
		>[0];
		const accepts = compileDocument(form, target);
		return (instance) =>
			accepts({
				id: 'f',
				steps: [],
				validationMode: 'onSubmit',
				reValidateMode: 'onChange',
				navigation: 'linear',
				actions: [instance],
			});
	}

	const base = { id: 'save', $type: 'custom', url: '/save' };

	describe.each(drafts)('for %s', (target) => {
		test('a closed object admits the envelope keys and still refuses an unknown one', () => {
			const closed = actionWriting(() => ({
				type: 'object',
				properties: { url: { type: 'string' } },
				required: ['url'],
				additionalProperties: false,
			}));
			for (const accepts of acceptors(closed, target)) {
				expect(accepts({ ...base, enabled: true, triggers: ['form_submit'] })).toBe(true);
				expect(accepts({ ...base, extra: 1 })).toBe(false);
				expect(accepts({ id: 'save', $type: 'custom' })).toBe(false);
				expect(accepts({ $type: 'custom', url: '/save' })).toBe(false);
				expect(accepts({ ...base, triggers: [{ trigger: 'form_submit', debounce: 300 }] })).toBe(false);
			}
		});

		test('an open object stays open, and an object closed over a schema checks the keys it allows', () => {
			const open = actionWriting(() => ({
				type: 'object',
				properties: { url: { type: 'string' } },
				required: ['url'],
				additionalProperties: { type: 'number' },
				patternProperties: { '^x-': { type: 'boolean' } },
			}));
			for (const accepts of acceptors(open, target)) {
				expect(accepts({ ...base, enabled: true, extra: 1, 'x-flag': true })).toBe(true);
				expect(accepts({ ...base, extra: 'one' })).toBe(false);
				expect(accepts({ ...base, 'x-flag': 'yes' })).toBe(false);
				expect(accepts({ id: 'save', $type: 'custom' })).toBe(false);
			}
		});

		test('a recursive schema asks the envelope of the entry only, not of its nested levels', () => {
			const recursive = actionWriting(() => ({
				type: 'object',
				properties: { url: { type: 'string' }, next: { $ref: '#' } },
				required: ['url'],
				additionalProperties: false,
			}));
			for (const accepts of acceptors(recursive, target)) {
				expect(accepts({ ...base, next: { url: '/b', next: { url: '/c' } } })).toBe(true);
				expect(accepts({ ...base, next: { url: '/b', extra: 1 } })).toBe(false);
				expect(accepts({ ...base, next: { id: 'nested', url: '/b' } })).toBe(false);
			}
		});

		test('a property with an $id of its own inside a recursive root is declared once', () => {
			const childId = 'https://example.test/schemas/child.json';
			const nested = actionWriting(() => ({
				type: 'object',
				properties: {
					url: { type: 'string' },
					next: { $ref: '#' },
					child: {
						$id: childId,
						type: 'object',
						properties: { name: { type: 'string' }, again: { $ref: '#' } },
						required: ['name'],
						additionalProperties: false,
					},
				},
				required: ['url'],
				additionalProperties: false,
			}));
			for (const accepts of acceptors(nested, target)) {
				expect(accepts({ ...base, child: { name: 'a', again: { name: 'b' } }, next: { url: '/b' } })).toBe(
					true,
				);
				expect(accepts({ ...base, child: { name: 'a', again: { id: 'x' } } })).toBe(false);
				expect(accepts({ ...base, child: { name: 'a', extra: 1 } })).toBe(false);
			}
			const written = generateFormConfigSchema(nested, { target });
			expect(JSON.stringify(written).split(childId)).toHaveLength(2);
		});

		test('a pointer into the root and a definition of the name the engine takes both keep their meaning', () => {
			const taken = actionWriting((t) => ({
				type: 'object',
				properties: {
					url: { type: 'string' },
					again: { $ref: '#/properties/url' },
					extra: { $ref: `#/${defsKey(t)}/action-arguments` },
				},
				required: ['url'],
				additionalProperties: false,
				[defsKey(t)]: { 'action-arguments': { type: 'integer' } },
			}));
			for (const accepts of acceptors(taken, target)) {
				expect(accepts({ ...base, again: '/again', extra: 1 })).toBe(true);
				expect(accepts({ ...base, again: 1 })).toBe(false);
				expect(accepts({ ...base, extra: 'one' })).toBe(false);
			}
		});

		test('a reference to the root or into it from a definition means the arguments, as from a property', () => {
			const wrapped = actionWriting((t) => ({
				type: 'object',
				properties: { url: { type: 'string' }, wrapper: { $ref: `#/${defsKey(t)}/wrapper` } },
				required: ['url'],
				additionalProperties: false,
				[defsKey(t)]: {
					wrapper: {
						type: 'object',
						properties: { next: { $ref: '#' }, sibling: { $ref: '#/properties/url' } },
						additionalProperties: false,
					},
				},
			}));
			for (const accepts of acceptors(wrapped, target)) {
				expect(accepts({ ...base, wrapper: { next: { url: '/b' }, sibling: '/c' } })).toBe(true);
				expect(accepts({ ...base, wrapper: { next: { id: 'nested', url: '/b' } } })).toBe(false);
				expect(accepts({ ...base, wrapper: { sibling: 1 } })).toBe(false);
			}
		});

		test('the definitions of the root still resolve from its properties', () => {
			const defined = actionWriting((t) => ({
				type: 'object',
				properties: { url: { $ref: `#/${defsKey(t)}/link` } },
				required: ['url'],
				additionalProperties: false,
				[defsKey(t)]: { link: { type: 'string', minLength: 1 } },
			}));
			for (const accepts of acceptors(defined, target)) {
				expect(accepts(base)).toBe(true);
				expect(accepts({ ...base, url: '' })).toBe(false);
			}
		});

		test('a plain object that carries annotations is still accepted', () => {
			const annotated = actionWriting(() => ({
				title: 'Open a link',
				description: 'Opens the link.',
				$comment: 'kept as it is',
				examples: [{ url: '/a' }],
				deprecated: false,
				type: 'object',
				properties: { url: { type: 'string' } },
				required: ['url'],
				additionalProperties: false,
			}));
			for (const accepts of acceptors(annotated, target)) {
				expect(accepts(base)).toBe(true);
				expect(accepts({ ...base, extra: 1 })).toBe(false);
			}
		});

		test('for io output, an open object keeps its own keys', () => {
			const open = actionWriting(() => ({
				type: 'object',
				properties: { url: { type: 'string' } },
				required: ['url'],
			}));
			for (const accepts of acceptors(open, target, 'output')) {
				expect(accepts({ ...base, enabled: true })).toBe(true);
				expect(accepts({ ...base, extra: 1 })).toBe(true);
				expect(accepts({ id: 'save', $type: 'custom' })).toBe(false);
			}
		});

		describe.each([
			[
				'a root $ref',
				(t: Target) => ({ $ref: `#/${defsKey(t)}/args`, [defsKey(t)]: { args: { type: 'object' } } }),
				'$ref',
			],
			['a union', () => ({ anyOf: [{ type: 'object' }, { type: 'null' }] }), 'anyOf'],
			['an allOf', () => ({ allOf: [{ type: 'object', properties: { url: { type: 'string' } } }] }), 'allOf'],
			['a string', () => ({ type: 'string' }), 'type'],
			['no type and no properties', () => ({}), 'no type'],
			['an $id of its own', () => ({ $id: 'https://example.test/args.json', type: 'object' }), '$id'],
			[
				'a minProperties',
				() => ({ type: 'object', properties: { url: { type: 'string' } }, minProperties: 3 }),
				'minProperties',
			],
			[
				'a propertyNames',
				() => ({ type: 'object', properties: { url: { type: 'string' } }, propertyNames: { maxLength: 5 } }),
				'propertyNames',
			],
			[
				'a dependentRequired',
				(t: Target) => ({
					type: 'object',
					properties: { url: { type: 'string' } },
					[t === 'draft-07' ? 'dependencies' : 'dependentRequired']: { url: ['id'] },
				}),
				'dependen',
			],
		])('a root that is %s is refused at export', (_name, root, what) => {
			const refused = actionWriting((t) => root(t));

			test.each([
				['the action document', () => generateActionConfigSchema(refused, 'custom', { target })],
				['the collection', () => generateJSONSchemaCollection(refused, { target })],
				['the form document', () => generateFormConfigSchema(refused, { target })],
			])('in %s', (_path, write) => {
				const error = thrown(write);

				expect(error).toBeInstanceOf(RegistryError);
				expect(error).toMatchObject({
					code: 'action-arguments-not-an-object',
					$type: 'custom',
					kind: 'Action',
				});
				expect((error as Error).message).toContain("'custom'");
				expect((error as Error).message).toContain(what);
				expect((error as Error).message).toContain("make the root of the action's schema an object");
			});
		});
	});
});
