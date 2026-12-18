import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { acceptsTypes, declaredInputs, outputMember } from '@/lib/validate-form/derivation-schema';

describe('declaredInputs', () => {
	test('reads the names, the required ones and the JSON types of an object schema', () => {
		const declared = declaredInputs(
			z.strictObject({ age: z.number(), note: z.optional(z.string()), flag: z.union([z.boolean(), z.string()]) }),
		);
		expect(declared?.names).toEqual(['age', 'note', 'flag']);
		expect(declared?.required).toEqual(['age', 'flag']);
		expect(declared?.types.get('age')).toEqual(['number']);
		expect(declared?.types.get('flag')).toEqual(['boolean', 'string']);
	});

	test('a schema that is not an object with properties says nothing', () => {
		expect(declaredInputs(z.number())).toBeUndefined();
		expect(declaredInputs(z.record(z.string(), z.number()))).toBeUndefined();
		expect(
			declaredInputs(z.union([z.strictObject({ a: z.number() }), z.strictObject({ b: z.number() })])),
		).toBeUndefined();
	});

	test('a schema with no JSON Schema, or whose converter throws, says nothing', () => {
		const none = {
			'~standard': { version: 1 as const, vendor: 'test', validate: (value: unknown) => ({ value }) },
		};
		expect(declaredInputs(none)).toBeUndefined();
		const throwing = {
			'~standard': {
				version: 1 as const,
				vendor: 'test',
				validate: (value: unknown) => ({ value }),
				jsonSchema: {
					input: () => {
						throw new Error('no');
					},
					output: () => {
						throw new Error('no');
					},
				},
			},
		};
		expect(declaredInputs(throwing)).toBeUndefined();
	});

	test('a member with no type is unknown and a transform reads as the type it accepts', () => {
		const declared = declaredInputs(
			z.strictObject({
				any: z.unknown(),
				piped: z.pipe(
					z.number(),
					z.transform((value) => String(value)),
				),
			}),
		);
		expect(declared?.types.get('any')).toBeUndefined();
		expect(declared?.types.get('piped')).toEqual(['number']);
	});

	test('integer reads as number, and an enum by the types of its items', () => {
		const declared = declaredInputs(
			z.strictObject({ count: z.int(), size: z.enum(['s', 'm']), digit: z.literal(1) }),
		);
		expect(declared?.types.get('count')).toEqual(['number']);
		expect(declared?.types.get('size')).toEqual(['string']);
		expect(declared?.types.get('digit')).toEqual(['number']);
	});
});

describe('outputMember', () => {
	const output = z.strictObject({
		monthly: z.number(),
		peak: z.strictObject({ capital: z.number() }),
		series: z.array(z.strictObject({ year: z.number() })),
	});

	test.each([
		['monthly', 'found'],
		['peak.capital', 'found'],
		['series.0.year', 'found'],
		['series.12', 'found'],
		['peak.depth', 'missing'],
		['nothing', 'missing'],
		['series.year', 'missing'],
		['monthly.deeper', 'missing'],
	])('%s is %s', (path, expected) => {
		expect(outputMember(output, path)).toBe(expected);
	});

	test('an object that allows other members, a union and an unknown schema are not refused', () => {
		expect(outputMember(z.looseObject({ a: z.number() }), 'b')).toBe('unknown');
		expect(outputMember(z.union([z.strictObject({ a: z.number() }), z.number()]), 'b')).toBe('unknown');
		expect(outputMember(z.unknown(), 'b')).toBe('unknown');
		expect(
			outputMember(
				z.pipe(
					z.number(),
					z.transform((value) => ({ a: value })),
				),
				'a',
			),
		).toBe('unknown');
	});
});

describe('acceptsTypes', () => {
	test.each([
		[['number'], ['number'], true],
		[['string'], ['number'], false],
		[['number', 'boolean'], ['number'], true],
		[['array'], ['number'], false],
		[['string', 'null'], ['string'], true],
		[['boolean'], ['number'], false],
	])('a field of %j feeding an input of %j is %s', (field, member, expected) => {
		expect(acceptsTypes(field, member)).toBe(expected);
	});
});
