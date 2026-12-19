import { describe, expect, test } from 'vitest';
import type { SchemaObject } from 'ajv';
import { createFormEngine } from '@/engine/create-form-engine';
import { CheckboxElementContract, InputElementContract, SelectElementContract } from '@/default-elements';
import { compileCollectionEntry, compileDocument } from '../lib/compile-json-schema';
import { generateFormConfigSchema, generateJSONSchemaCollection, getFormConfigStandardSchema } from '@/json-schema';

const engine = createFormEngine({
	elements: [InputElementContract, SelectElementContract, CheckboxElementContract].map((contract) => ({
		...contract,
		render: () => null,
	})),
});

const oneElement = createFormEngine({ elements: [{ ...InputElementContract, render: () => null }] });

const occurrences = (text: string, phrase: string) => text.split(phrase).length - 1;

const SHARED = ['grid-item', 'grid-item-breakpoint', 'grid-layout', 'grid-layout-breakpoint', 'constraint'];
const TARGETS = ['draft-2020-12', 'draft-07', 'draft-04'] as const;
/** The name `hoist: 'repeated'` gives a definition: a hint, then the hash of its content. */
const HOISTED_NAME = /-[0-9a-z]{8}(?:-\d+)?$/;

type Node = Record<string, unknown>;

const definitionsOf = (document: Node): Record<string, Node> =>
	(document.$defs ?? document.definitions ?? {}) as Record<string, Node>;

/** The definition a `$ref` names, if it names one. */
function definitionName(ref: unknown): string | undefined {
	return typeof ref === 'string' ? /^#\/(?:\$defs|definitions)\/(.+)$/.exec(ref)?.[1] : undefined;
}

/**
 * The document with every reference to a definition replaced by the definition, and the definitions no reference
 * needs any more removed: the document as it reads with nothing defined once. A definition that refers to itself,
 * directly or through others, is kept where it recurs, as no document could write it out.
 *
 * @remarks A reference with siblings is an `allOf` of the one `$ref` before draft 2019-09; it is merged the same way.
 */
function inlineDefinitions(document: Node): Node {
	const definitions = definitionsOf(document);
	const kept = new Set<string>();
	const referenced = (node: Node): string | undefined => {
		const direct = definitionName(node.$ref);
		if (direct !== undefined) return direct;
		const [only, ...rest] = Array.isArray(node.allOf) ? (node.allOf as Node[]) : [];
		return only && rest.length === 0 && Object.keys(only).length === 1 ? definitionName(only.$ref) : undefined;
	};
	const walk = (value: unknown, expanding: readonly string[]): unknown => {
		if (Array.isArray(value)) return value.map((item) => walk(item, expanding));
		if (value === null || typeof value !== 'object') return value;
		const node = value as Node;
		const name = referenced(node);
		if (name !== undefined && definitions[name] !== undefined) {
			if (expanding.includes(name)) {
				kept.add(name);
				return node;
			}
			const { $ref: _ref, allOf: _allOf, ...siblings } = node;
			return walk({ ...definitions[name], ...siblings }, [...expanding, name]);
		}
		return Object.fromEntries(
			Object.entries(node)
				.filter(
					([key]) =>
						!(expanding.length === 0 && node === document && (key === '$defs' || key === 'definitions')),
				)
				.map(([key, child]) => [key, walk(child, expanding)]),
		);
	};
	const inlined = walk(document, []) as Node;
	const keyword = document.$defs === undefined ? 'definitions' : '$defs';
	const recurring: Record<string, unknown> = {};
	for (let added = true; added;) {
		added = false;
		for (const name of kept) {
			if (name in recurring) continue;
			recurring[name] = walk(definitions[name], [name]);
			added = true;
		}
	}
	return Object.keys(recurring).length > 0 ? { ...inlined, [keyword]: recurring } : inlined;
}

/** JSON with the keys of every object sorted, so two schemas that differ only in key order read the same. */
const canonical = (value: unknown): string =>
	JSON.stringify(value, (_key, item: unknown) =>
		item !== null && typeof item === 'object' && !Array.isArray(item)
			? Object.fromEntries(Object.entries(item).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
			: item,
	);

const SCHEMA_KEYWORDS = new Set(['items', 'additionalItems', 'additionalProperties', 'not', 'if', 'then', 'else']);
const SCHEMA_LISTS = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems', 'items']);
const SCHEMA_MAPS = new Set(['properties', 'patternProperties', '$defs', 'definitions']);

/** How often each subschema of a document is written, by its canonical JSON, skipping the definitions themselves. */
function subschemaCounts(document: Node): Map<string, number> {
	const counts = new Map<string, number>();
	const visit = (schema: unknown, isDefinition = false) => {
		if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) return;
		if (!isDefinition) {
			const text = canonical(schema);
			counts.set(text, (counts.get(text) ?? 0) + 1);
		}
		for (const [key, value] of Object.entries(schema)) {
			if (SCHEMA_LISTS.has(key) && Array.isArray(value)) value.forEach((item) => visit(item));
			else if (SCHEMA_KEYWORDS.has(key)) visit(value);
			else if (SCHEMA_MAPS.has(key) && value !== null && typeof value === 'object') {
				for (const child of Object.values(value)) visit(child, key === '$defs' || key === 'definitions');
			}
		}
	};
	for (const definition of Object.values(definitionsOf(document))) visit(definition);
	visit({ ...document, $defs: undefined, definitions: undefined });
	return counts;
}

const field = (overrides: Node = {}) => ({ $type: 'input', id: 'email', name: 'email', ...overrides });
const formWith = (element: Node, form: Node = {}) => ({
	id: 'signup',
	steps: [{ id: 'main', title: 'Main', elements: [element] }],
	...form,
});

/** Form configs that reach every shared subschema, each named by what it holds; some are valid and some are not. */
const documents: Record<string, unknown> = {
	'a plain field': formWith(field()),
	'a field placed on the grid': formWith(field({ grid: { area: 'contact', span: 2, start: 1 } })),
	'a field placed per breakpoint': formWith(field({ grid: { span: 'all', responsive: { md: { span: 2 } } } })),
	'a field with an area name the grid reserves': formWith(field({ grid: { area: 'auto' } })),
	'a field at grid line 0': formWith(field({ grid: { start: 0 } })),
	'a field with an unknown grid key': formWith(field({ grid: { colour: 'red' } })),
	'a breakpoint with an unknown key': formWith(field({ grid: { responsive: { md: { colour: 'red' } } } })),
	'a field shown by a constraint': formWith(
		field({ constraints: [{ field: 'plan', $type: 'show', operator: 'equals', value: 'pro' }] }),
	),
	'a constraint with an operator no constraint has': formWith(
		field({ constraints: [{ field: 'plan', $type: 'show', operator: 'resembles', value: 'pro' }] }),
	),
	'a list operator given one value': formWith(
		field({ constraints: [{ field: 'plan', $type: 'hide', operator: 'in', value: 'pro' }] }),
	),
	'a form grid of drawn areas': formWith(field(), { grid: { columns: 2, areas: ['contact contact'] } }),
	'a form grid per breakpoint': formWith(field(), { grid: { columns: 1, responsive: { md: { columns: 2 } } } }),
	'a form grid of zero columns': formWith(field(), { grid: { columns: 0 } }),
	'a step grid with an unknown key': {
		id: 'signup',
		steps: [{ id: 'main', title: 'Main', grid: { rows: 2 }, elements: [field()] }],
	},
};

describe('the form config JSON Schema defines the subschemas its elements share once', () => {
	test.each(TARGETS)('under its definitions, as often for three elements as for one, for %s', (target) => {
		const document = generateFormConfigSchema(engine, { io: 'input', target }) as Node;
		const text = JSON.stringify(document);
		const single = JSON.stringify(generateFormConfigSchema(oneElement, { io: 'input', target }));

		expect(Object.keys(definitionsOf(document))).toEqual(expect.arrayContaining(SHARED));
		for (const phrase of [
			'Name of the cell group this item fills in the grid areas template.',
			'The source field. A bare name is a sibling',
		]) {
			expect(occurrences(single, phrase), phrase).toBeGreaterThan(0);
			expect(occurrences(text, phrase), phrase).toBe(occurrences(single, phrase));
		}
	});

	test('at less than half the size of the document that writes them in every element', () => {
		const document = generateFormConfigSchema(engine, { io: 'input' }) as Node;

		expect(JSON.stringify(document).length * 2).toBeLessThan(JSON.stringify(inlineDefinitions(document)).length);
	});

	test.each(TARGETS)('and accepts exactly the documents the inlined schema accepts, for %s', (target) => {
		const document = generateFormConfigSchema(engine, { io: 'input', target }) as Node;
		const inlined = inlineDefinitions(document);
		const hoisted = compileDocument(document as SchemaObject, target);
		const written = compileDocument(inlined as SchemaObject, target);

		const verdicts = Object.entries(documents).map(([name, config]) => [name, hoisted(config)] as const);

		expect(JSON.stringify(inlined)).not.toMatch(/(?:\$defs|definitions)\/(?:grid-|constraint")/);
		expect(verdicts).toEqual(Object.entries(documents).map(([name, config]) => [name, written(config)]));
		expect(new Set(verdicts.map(([, valid]) => valid))).toEqual(new Set([true, false]));
	});

	test.each(TARGETS)('and the collection entry of an element resolves them, for %s', (target) => {
		const uri = (id: string) => `https://example.test/schemas/${id}.json`;
		const collection = generateJSONSchemaCollection(engine, { io: 'input', target, uri }) as unknown as {
			schemas: Record<string, SchemaObject>;
		};
		const accepts = compileCollectionEntry(collection, uri('element:input'), target);

		expect(Object.keys(collection.schemas)).toEqual(expect.arrayContaining(SHARED));
		expect(accepts(field({ grid: { area: 'contact', responsive: { md: { span: 2 } } } }))).toBe(true);
		expect(accepts(field({ grid: { responsive: { md: { colour: 'red' } } } }))).toBe(false);
		expect(
			accepts(field({ constraints: [{ field: 'plan', $type: 'show', operator: 'equals', value: 'pro' }] })),
		).toBe(true);
		expect(accepts(field({ constraints: [{ field: 'plan', $type: 'show', operator: 'resembles' }] }))).toBe(false);
	});
});

describe('the form config JSON Schema defines nothing else by default', () => {
	test.each(TARGETS)('so it has no definition named by its content, for %s', (target) => {
		const document = generateFormConfigSchema(engine, { io: 'input', target }) as Node;
		const standard = getFormConfigStandardSchema(engine)['~standard'].jsonSchema.input({ target }) as Node;

		expect(Object.keys(definitionsOf(document)).filter((name) => HOISTED_NAME.test(name))).toEqual([]);
		expect(standard).toEqual(document);
	});

	test('and refuses a hoist it does not know', () => {
		// @ts-expect-error -- 'all' is not a hoist
		expect(() => generateFormConfigSchema(engine, { hoist: 'all' })).toThrow(/hoist "all"/);
		expect(() =>
			getFormConfigStandardSchema(engine)['~standard'].jsonSchema.input({
				target: 'draft-2020-12',
				libraryOptions: { hoist: true },
			}),
		).toThrow(/hoist true/);
	});
});

describe("with hoist: 'repeated', the form config JSON Schema defines every subschema it repeats once", () => {
	const reversed = createFormEngine({
		elements: [CheckboxElementContract, SelectElementContract, InputElementContract].map((contract) => ({
			...contract,
			render: () => null,
		})),
	});

	test.each(TARGETS)('so no subschema worth a reference is written twice, for %s', (target) => {
		const document = generateFormConfigSchema(engine, { io: 'input', target, hoist: 'repeated' }) as Node;
		const repeated = [...subschemaCounts(document)].filter(([text, count]) => count > 1 && text.length > 120);

		expect(Object.keys(definitionsOf(document)).filter((name) => HOISTED_NAME.test(name))).not.toEqual([]);
		expect(repeated.map(([text]) => text.slice(0, 80))).toEqual([]);
	});

	test.each(TARGETS)('as the Standard JSON Schema writes it with the same library option, for %s', (target) => {
		const document = generateFormConfigSchema(engine, { io: 'output', target, hoist: 'repeated' }) as Node;
		const standard = getFormConfigStandardSchema(engine)['~standard'].jsonSchema.output({
			target,
			libraryOptions: { hoist: 'repeated' },
		}) as Node;

		expect(standard).toEqual(document);
	});

	test.each(TARGETS)(
		'losslessly: written out again, it is the default document with nothing defined once, for %s',
		(target) => {
			const plain = generateFormConfigSchema(engine, { io: 'input', target }) as Node;
			const hoisted = generateFormConfigSchema(engine, { io: 'input', target, hoist: 'repeated' }) as Node;

			expect(canonical(inlineDefinitions(hoisted))).toBe(canonical(inlineDefinitions(plain)));
			expect(JSON.stringify(hoisted).length).toBeLessThan(JSON.stringify(plain).length);
		},
	);

	test.each(TARGETS)('and accepts exactly the documents the default document accepts, for %s', (target) => {
		const plain = compileDocument(
			generateFormConfigSchema(engine, { io: 'input', target }) as SchemaObject,
			target,
		);
		const hoisted = compileDocument(
			generateFormConfigSchema(engine, { io: 'input', target, hoist: 'repeated' }) as SchemaObject,
			target,
		);

		expect(Object.values(documents).map((config) => hoisted(config))).toEqual(
			Object.values(documents).map((config) => plain(config)),
		);
	});

	test.each(TARGETS)(
		'under names of their content, whatever order the elements were registered in, for %s',
		(target) => {
			const one = generateFormConfigSchema(engine, { io: 'input', target, hoist: 'repeated' }) as Node;
			const other = generateFormConfigSchema(reversed, { io: 'input', target, hoist: 'repeated' }) as Node;

			expect(Object.keys(definitionsOf(other)).toSorted()).toEqual(Object.keys(definitionsOf(one)).toSorted());
			for (const [name, definition] of Object.entries(definitionsOf(one))) {
				expect(canonical(definitionsOf(other)[name]), name).toBe(canonical(definition));
			}
		},
	);
});
