import { describe, expect, test } from 'vitest';
import type { SchemaObject } from 'ajv';
import { createFormEngine } from '@/engine/create-form-engine';
import { CheckboxElementContract, InputElementContract, SelectElementContract } from '@/default-elements';
import { compileCollectionEntry, compileDocument } from '../lib/compile-json-schema';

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

type Node = Record<string, unknown>;

const definitionsOf = (document: Node): Record<string, Node> =>
	(document.$defs ?? document.definitions ?? {}) as Record<string, Node>;

/** The shared definition a `$ref` names, if it names one. */
function sharedId(ref: unknown): string | undefined {
	const id = typeof ref === 'string' ? /^#\/(?:\$defs|definitions)\/(.+)$/.exec(ref)?.[1] : undefined;
	return id !== undefined && SHARED.includes(id) ? id : undefined;
}

/**
 * The document with every reference to a shared definition replaced by the definition, and those definitions removed:
 * the document as it was written before the export defined them once.
 *
 * @remarks A reference with siblings is an `allOf` of the one `$ref` before draft 2019-09; it is merged the same way.
 */
function inlineShared(document: Node): Node {
	const definitions = definitionsOf(document);
	const referenced = (node: Node): string | undefined => {
		const direct = sharedId(node.$ref);
		if (direct !== undefined) return direct;
		const [only, ...rest] = Array.isArray(node.allOf) ? (node.allOf as Node[]) : [];
		return only && rest.length === 0 && Object.keys(only).length === 1 ? sharedId(only.$ref) : undefined;
	};
	const walk = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(walk);
		if (value === null || typeof value !== 'object') return value;
		const node = value as Node;
		const id = referenced(node);
		if (id !== undefined) {
			const { $ref: _ref, allOf: _allOf, ...siblings } = node;
			return walk({ ...definitions[id], ...siblings });
		}
		return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, walk(child)]));
	};
	const inlined = walk(document) as Node;
	const inlinedDefinitions = definitionsOf(inlined);
	for (const id of SHARED) delete inlinedDefinitions[id];
	return inlined;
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
		const document = engine.generateFormConfigSchema({ io: 'input', target }) as Node;
		const text = JSON.stringify(document);
		const single = JSON.stringify(oneElement.generateFormConfigSchema({ io: 'input', target }));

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
		const document = engine.generateFormConfigSchema({ io: 'input' }) as Node;

		expect(JSON.stringify(document).length * 2).toBeLessThan(JSON.stringify(inlineShared(document)).length);
	});

	test.each(TARGETS)('and accepts exactly the documents the inlined schema accepts, for %s', (target) => {
		const document = engine.generateFormConfigSchema({ io: 'input', target }) as Node;
		const inlined = inlineShared(document);
		const hoisted = compileDocument(document as SchemaObject, target);
		const written = compileDocument(inlined as SchemaObject, target);

		const verdicts = Object.entries(documents).map(([name, config]) => [name, hoisted(config)] as const);

		expect(JSON.stringify(inlined)).not.toMatch(/(?:\$defs|definitions)\/(?:grid-|constraint")/);
		expect(verdicts).toEqual(Object.entries(documents).map(([name, config]) => [name, written(config)]));
		expect(new Set(verdicts.map(([, valid]) => valid))).toEqual(new Set([true, false]));
	});

	test.each(TARGETS)('and the collection entry of an element resolves them, for %s', (target) => {
		const uri = (id: string) => `https://example.test/schemas/${id}.json`;
		const collection = engine.generateJSONSchemaCollection({ io: 'input', target, uri }) as unknown as {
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
