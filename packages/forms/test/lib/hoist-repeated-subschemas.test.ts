import { describe, expect, test } from 'vitest';
import { hoistRepeatedSubschemas } from '@/lib/hoist-repeated-subschemas';

type Node = Record<string, unknown>;

/** A subschema long enough that writing it twice costs more than a reference and a definition. */
const address = (extra: Node = {}): Node => ({
	type: 'object',
	properties: {
		street: { type: 'string', description: 'The street and house number of the address' },
		city: { type: 'string', description: 'The city or town the address is in' },
	},
	required: ['street', 'city'],
	...extra,
});

const definitionsOf = (document: Node, keyword = '$defs') => (document[keyword] ?? {}) as Record<string, Node>;

describe('hoistRepeatedSubschemas', () => {
	test('defines a repeated subschema once and refers to it from every place it was written', () => {
		const document = hoistRepeatedSubschemas(
			{ type: 'object', properties: { home: address(), work: address() } },
			'draft-2020-12',
		);
		const [name, ...others] = Object.keys(definitionsOf(document));

		expect(others).toEqual([]);
		expect(definitionsOf(document)[name ?? '']).toEqual(address());
		expect(document.properties).toEqual({ home: { $ref: `#/$defs/${name}` }, work: { $ref: `#/$defs/${name}` } });
	});

	test.each([
		['draft-07', 'definitions'],
		['draft-04', 'definitions'],
		['openapi-3.0', 'definitions'],
		['draft-2020-12', '$defs'],
	] as const)('writes the definitions of %s under %s', (target, keyword) => {
		const document = hoistRepeatedSubschemas({ anyOf: [address(), address()] }, target);
		const [name] = Object.keys(definitionsOf(document, keyword));

		expect(document.anyOf).toEqual([{ $ref: `#/${keyword}/${name}` }, { $ref: `#/${keyword}/${name}` }]);
	});

	test('names a definition by its content, whatever order or path it was found at', () => {
		const one = hoistRepeatedSubschemas({ properties: { a: address(), b: address() } }, 'draft-2020-12');
		const other = hoistRepeatedSubschemas(
			{ items: { anyOf: [{ type: 'null' }, address()] }, properties: { z: address() } },
			'draft-2020-12',
		);

		expect(Object.keys(definitionsOf(one))).toEqual(Object.keys(definitionsOf(other)));
		expect(Object.keys(definitionsOf(one))[0]).toMatch(/^object-[0-9a-z]{8}$/);
	});

	test('keeps the name of a definition when a larger repeat joins the document', () => {
		const alone = hoistRepeatedSubschemas({ properties: { a: address(), b: address() } }, 'draft-2020-12');
		const large = { type: 'object', title: 'Contact', properties: { home: address(), phone: { type: 'string' } } };
		const joined = hoistRepeatedSubschemas(
			{ properties: { a: address(), b: address(), c: large, d: structuredClone(large) } },
			'draft-2020-12',
		);
		const [name] = Object.keys(definitionsOf(alone));

		expect(Object.keys(definitionsOf(joined))).toHaveLength(2);
		expect(Object.keys(definitionsOf(joined))).toContain(name);
		expect(Object.keys(definitionsOf(joined))).toContainEqual(expect.stringMatching(/^contact-[0-9a-z]{8}$/));
	});

	test('reads key order as no difference', () => {
		const reordered = Object.fromEntries(Object.entries(address()).toReversed());
		const document = hoistRepeatedSubschemas({ anyOf: [address(), reordered] }, 'draft-2020-12');

		expect(Object.keys(definitionsOf(document))).toHaveLength(1);
	});

	test('refers to a definition the document already has rather than defining its content again', () => {
		const document = hoistRepeatedSubschemas(
			{ $defs: { address: address() }, properties: { home: address(), work: { $ref: '#/$defs/address' } } },
			'draft-2020-12',
		);

		expect(definitionsOf(document)).toEqual({ address: address() });
		expect(document.properties).toEqual({ home: { $ref: '#/$defs/address' }, work: { $ref: '#/$defs/address' } });
	});

	test('leaves a subschema written once, and one too small to save anything', () => {
		const written = { properties: { home: address(), age: { type: 'integer' }, size: { type: 'integer' } } };

		expect(hoistRepeatedSubschemas(structuredClone(written), 'draft-2020-12')).toEqual(written);
	});

	test('never reads data as a schema: const, enum, default and examples stay as written', () => {
		const written = {
			properties: { home: address() },
			default: address(),
			examples: [address()],
			const: address(),
			enum: [address()],
		};

		expect(hoistRepeatedSubschemas(structuredClone(written), 'draft-2020-12')).toEqual(written);
	});

	test('reads a property named like a keyword as a property', () => {
		const document = hoistRepeatedSubschemas(
			{ properties: { default: address(), const: address() } },
			'draft-2020-12',
		);

		expect(Object.keys(definitionsOf(document))).toHaveLength(1);
	});

	test('keeps a subschema that a pointer reads through where it is', () => {
		const written = {
			$defs: { pick: { $ref: '#/properties/home/properties/city' } },
			properties: { home: address(), work: address() },
		};
		const document = hoistRepeatedSubschemas(structuredClone(written), 'draft-2020-12');
		const properties = document.properties as Record<string, Node>;

		expect(properties.home).toEqual(address());
		expect(properties.work).toEqual(written.properties.work);
	});

	test('reads a pointer held by a property named like a data keyword', () => {
		const written = {
			properties: { default: { $ref: '#/properties/home/properties/city' }, home: address(), work: address() },
		};
		const document = hoistRepeatedSubschemas(structuredClone(written), 'draft-2020-12');

		expect((document.properties as Record<string, Node>).home).toEqual(address());
	});

	test('reads a pointer that does not decode as pointing at nothing, and does not throw', () => {
		const document = hoistRepeatedSubschemas(
			{ properties: { odd: { $ref: '#/properties/100%' }, home: address(), work: address() } },
			'draft-2020-12',
		);

		expect(Object.keys(definitionsOf(document))).toHaveLength(1);
	});

	test('keeps a copy inside a resource of its own where it is, and defines the copies outside it', () => {
		const document = hoistRepeatedSubschemas(
			{
				properties: {
					resource: { $id: 'https://example.test/resource', properties: { inner: address() } },
					a: address(),
					b: address(),
				},
			},
			'draft-2020-12',
		);
		const properties = document.properties as Record<string, Node>;

		expect(properties.resource).toEqual({ $id: 'https://example.test/resource', properties: { inner: address() } });
		expect(properties.a).toEqual(properties.b);
		expect(properties.a).toHaveProperty('$ref');
	});

	test('keeps a subschema that holds an identifier or an anchor where it is', () => {
		const written = {
			properties: {
				a: address({ $id: 'https://example.test/address' }),
				b: address({ $id: 'https://example.test/address' }),
				c: address({ $anchor: 'here' }),
				d: address({ $anchor: 'here' }),
			},
		};

		expect(hoistRepeatedSubschemas(structuredClone(written), 'draft-2020-12')).toEqual(written);
	});

	test('reads draft-04 `id` as an identifier, and `id` under properties as a property', () => {
		const withId = { properties: { a: address({ id: 'x' }), b: address({ id: 'x' }) } };
		const named = {
			properties: {
				a: address({ properties: { id: { type: 'string', description: 'The id of this address' } } }),
				b: address({ properties: { id: { type: 'string', description: 'The id of this address' } } }),
			},
		};

		expect(hoistRepeatedSubschemas(structuredClone(withId), 'draft-04')).toEqual(withId);
		expect(Object.keys(definitionsOf(hoistRepeatedSubschemas(named, 'draft-04'), 'definitions'))).toHaveLength(1);
	});

	test('hoists the larger subschema first and what repeats inside the definitions after it', () => {
		const city = { type: 'string', description: 'The city or town the address is in' };
		const document = hoistRepeatedSubschemas(
			{ properties: { home: address(), work: address(), town: city, place: city } },
			'draft-2020-12',
		);
		const definitions = Object.values(definitionsOf(document));

		expect(definitions).toHaveLength(2);
		expect(JSON.stringify(document).split('The city or town').length - 1).toBe(1);
	});

	test('is idempotent', () => {
		const once = hoistRepeatedSubschemas(
			{ properties: { home: address(), work: address(), list: { type: 'array', items: address() } } },
			'draft-2020-12',
		);

		expect(hoistRepeatedSubschemas(structuredClone(once), 'draft-2020-12')).toEqual(once);
	});
});
