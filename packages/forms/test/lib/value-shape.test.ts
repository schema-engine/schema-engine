import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import * as classic from 'zod';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { valueKindOf } from '@/lib/validate-form/source-fields';
import { valueShapeOf } from '@/lib/value-shape';

type Json = Record<string, unknown>;

const STRUCTURAL = ['type', 'enum', 'const', 'anyOf', 'oneOf', 'allOf', 'not', 'items', 'prefixItems', 'properties'];

/**
 * A JSON Schema reduced to what `valueShapeOf` promises: the structural keywords, recursively, and whether a node
 * holds any other keyword, since the converter folds a union of bare types into a `type` list and a node with another
 * keyword (a length, a format, a default) is never bare.
 */
function reduced(json: unknown): unknown {
	if (typeof json !== 'object' || json === null) return json;
	if (Array.isArray(json)) return json.map(reduced);
	const node = json as Json;
	const out: Json = {};
	for (const key of Object.keys(node)) {
		if (key === '$schema') continue;
		const value = node[key];
		if (key === 'properties') {
			out[key] = Object.fromEntries(
				Object.entries(value as Json).map(([name, member]) => [name, reduced(member)]),
			);
		} else if (STRUCTURAL.includes(key) || key === 'required' || key === 'additionalProperties') {
			out[key] = reduced(value);
		} else {
			out.other = true;
		}
	}
	return out;
}

const record = z.record(z.string(), z.number());
const tree: z.ZodMiniType = z.object({ value: z.string(), children: z.array(z.lazy(() => tree)) });

/**
 * The schemas the reader is compared with the converter on, under every Zod version the packages support (the CI job
 * `Zod floor` runs them on the lowest, 4.5.0).
 *
 * @remarks
 * A record keyed by a numeric enum is left out: 4.5.0 writes its `required` and `propertyNames.enum` as numbers and
 * 4.6 as strings, and the engine reads neither of a record, so the reader follows the current version and the corpus
 * does not assert what the versions disagree on.
 */
const corpus: Record<string, StandardSchemaV1> = {
	string: z.string(),
	'string min': z.string().check(z.minLength(2)),
	email: z.email(),
	regex: z.string().check(z.regex(/^a/)),
	number: z.number(),
	'number min': z.number().check(z.minimum(1)),
	int: z.int(),
	boolean: z.boolean(),
	null: z.null(),
	'literal one': z.literal('a'),
	'literal many': z.literal(['a', 'b']),
	'literal mixed': z.literal(['a', 1]),
	'literal null': z.literal(null),
	enum: z.enum(['a', 'b']),
	'numeric enum': z.enum({ One: 1, Two: 2 }),
	'array of string': z.array(z.string()),
	'array of object': z.array(z.object({ name: z.string() })),
	'array min': z.array(z.string()).check(z.minLength(1)),
	tuple: z.tuple([z.string(), z.number()]),
	'tuple with rest': z.tuple([z.string()], z.number()),
	object: z.object({
		a: z.string(),
		b: z.optional(z.number()),
		c: z._default(z.string(), 'x'),
		d: z.nullable(z.string()),
	}),
	strictObject: z.strictObject({ a: z.string(), b: z.optional(z.number()) }),
	looseObject: z.looseObject({ a: z.string() }),
	catchall: z.catchall(z.object({ a: z.string() }), z.number()),
	record,
	'record with enum keys': z.record(z.enum(['a', 'b']), z.number()),
	'record with optional values': z.record(z.enum(['a', 'b']), z.optional(z.number())),
	'partial record': z.partialRecord(z.enum(['a', 'b']), z.number()),
	'union of types': z.union([z.number(), z.boolean()]),
	'union of literals': z.union([z.literal('a'), z.literal('b')]),
	'union with a string check': z.union([z.string().check(z.minLength(2)), z.number()]),
	'union with an int': z.union([z.int(), z.string()]),
	'union of objects': z.union([z.strictObject({ a: z.number() }), z.strictObject({ b: z.number() })]),
	'union with undefined': z.union([z.string(), z.undefined()]),
	'nested union': z.union([z.union([z.string(), z.number()]), z.boolean()]),
	'discriminated union': z.discriminatedUnion('kind', [
		z.object({ kind: z.literal('a'), a: z.string() }),
		z.object({ kind: z.literal('b'), b: z.number() }),
	]),
	xor: z.xor([z.string(), z.number()]),
	nullable: z.nullable(z.string()),
	'nullable literal': z.nullable(z.literal('x')),
	optional: z.optional(z.string()),
	nonoptional: z.nonoptional(z.optional(z.string())),
	default: z._default(z.number(), 1),
	'union with a default': z.union([z._default(z.string(), 'x'), z.number()]),
	'default on a transform': z._default(z.pipe(z.string(), z.transform(Number)), 1),
	'union with a default on a transform': z.union([
		z._default(z.pipe(z.string(), z.transform(Number)), 1),
		z.number(),
	]),
	'prefault on a transform': z.prefault(z.pipe(z.string(), z.transform(Number)), '1'),
	'object with a defaulted transform': z.object({ a: z._default(z.pipe(z.string(), z.transform(Number)), 1) }),
	prefault: z.prefault(z.string(), 'x'),
	catch: z.catch(z.string(), 'x'),
	readonly: z.readonly(z.string()),
	'union with a readonly': z.union([z.readonly(z.string()), z.number()]),
	transform: z.pipe(
		z.string(),
		z.transform((value) => value.length),
	),
	'transform first': z.pipe(
		z.transform((value) => String(value)),
		z.string(),
	),
	'pipe to a number': z.pipe(z.string(), z.coerce.number()),
	intersection: z.intersection(z.object({ a: z.string() }), z.object({ b: z.number() })),
	'closed intersection': z.intersection(z.strictObject({ a: z.string() }), z.strictObject({ b: z.number() })),
	'intersection of values': z.intersection(z.string(), z.string().check(z.minLength(1))),
	'intersection with a shared key': z.intersection(
		z.object({ a: z.string() }),
		z.object({ a: z.string(), b: z.number() }),
	),
	'intersection with a nested object': z.intersection(
		z.object({ a: z.object({ x: z.string() }) }),
		z.object({ a: z.object({ y: z.number() }) }),
	),
	'intersection of three': z.intersection(
		z.intersection(z.object({ a: z.string() }), z.object({ b: z.string() })),
		z.object({ c: z.string() }),
	),
	'intersection with a catchall': z.intersection(
		z.catchall(z.object({ a: z.string() }), z.number()),
		z.object({ b: z.number() }),
	),
	'intersection with a union': z.intersection(
		z.object({ a: z.string() }),
		z.union([z.object({ b: z.number() }), z.object({ c: z.number() })]),
	),
	date: z.date(),
	bigint: z.bigint(),
	custom: z.custom<File>(() => true),
	'custom with a type': z.custom<File>(() => true).register(z.globalRegistry, { type: 'string' }),
	file: z.file(),
	'template literal': z.templateLiteral(['a-', z.number()]),
	any: z.any(),
	unknown: z.unknown(),
	never: z.never(),
	undefined: z.undefined(),
	nan: z.nan(),
	set: z.set(z.string()),
	map: z.map(z.string(), z.number()),
	described: z.string().check(z.describe('A name')),
	'classic string': classic.string().min(2),
	'classic object': classic.object({ a: classic.string(), b: classic.number().optional() }),
	'classic union': classic.union([classic.string(), classic.number()]),
	'classic enum': classic.enum(['a', 'b']),
	'classic date': classic.date(),
};

describe('valueShapeOf reads the part of the JSON Schema the engine uses, as the Zod converter writes it', () => {
	test.each(
		Object.entries(corpus).flatMap(([name, schema]) => [
			[name, 'input', schema] as const,
			[name, 'output', schema] as const,
		]),
	)('%s (%s)', (_name, io, schema) => {
		const converted = z.toJSONSchema(schema as z.ZodMiniType, {
			target: 'draft-2020-12',
			io,
			unrepresentable: 'any',
		});
		expect(reduced(valueShapeOf(schema, io))).toEqual(reduced(converted));
	});

	test('a schema that refers to itself is open where it repeats, which the converter writes as a reference', () => {
		const shape = valueShapeOf(tree, 'input') as { properties: { children: { items: Json } } };
		expect(shape.properties.children.items).toEqual({});
	});
});

describe('where valueShapeOf answers differently from the converter, on purpose', () => {
	const item = z.object({ name: z.string() });
	const kindOf = (schema: StandardSchemaV1) => valueKindOf({ $type: 'x' }, { get: () => undefined } as never, schema);

	test('the items of a list are read in place where the converter writes a reference to a registered or recursive schema', () => {
		const registered = z.array(item.register(z.globalRegistry, { id: 'row-item' }));
		expect(z.toJSONSchema(registered, { io: 'input' })).toMatchObject({ items: { $ref: expect.any(String) } });
		expect(valueShapeOf(registered, 'input')).toMatchObject({ items: { type: 'object' } });
	});

	test('so a list of such records is rows, which is what its items are, and not a list of values', () => {
		expect(kindOf(z.array(item.register(z.globalRegistry, { id: 'row-item-2' })))).toBe('rows');
		expect(kindOf(z.array(item))).toBe('rows');
		expect(kindOf(z.array(z.string()))).toBe('list');
	});
});

describe('valueShapeOf reads any other schema through its own JSON Schema', () => {
	const written = { type: 'string', enum: ['a'] };
	const standard = (jsonSchema?: Json): StandardSchemaV1 =>
		({
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: (value: unknown) => ({ value }),
				...(jsonSchema && { jsonSchema: { input: () => jsonSchema, output: () => ({ type: 'number' }) } }),
			},
		}) as StandardSchemaV1;

	test('input and output', () => {
		expect(valueShapeOf(standard(written), 'input')).toEqual(written);
		expect(valueShapeOf(standard(written), 'output')).toEqual({ type: 'number' });
	});

	test('undefined for a schema that has none', () => {
		expect(valueShapeOf(standard(), 'input')).toBeUndefined();
	});
});
