import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineInput } from '@/types';
import { normalizeContainerFixture } from './container-fixture';
import { getElementContainerKind, holdsOwnValue, markNormalizedElementConfig } from '@/lib/normalized-form-config';
import { describe, expect, test } from 'vitest';
import {
	arrayItemScope,
	composeElementKey,
	composeElementKeys,
	composeFieldId,
	composeFieldName,
	objectFieldScope,
	walkNamedElements,
	walkLeafFields,
	collectInitialValues,
	createArrayRowDefault,
	flattenStepElements,
	type FieldScope,
} from '@/lib/field-scope';
import { anyValue } from '../lib/any-value';

const namedInput = { $type: 'input', id: 'street', name: 'street' };
const unnamedNote = { $type: 'note', id: 'hint' };

describe('field-scope', () => {
	test('object scopes join the child name onto the prefix', () => {
		const scope = objectFieldScope('address');

		expect(composeFieldName(namedInput, scope)).toBe('address.street');
		expect(composeFieldName(namedInput)).toBe('street');
	});

	test('unnamed display elements keep an undefined field path', () => {
		expect(composeFieldName(unnamedNote, objectFieldScope('address'))).toBeUndefined();
		expect(composeFieldName(unnamedNote, arrayItemScope('contacts', 0, 'item-a'))).toBeUndefined();
	});

	test('scalar array items replace the child name with the item path', () => {
		const scope = arrayItemScope('tags', 1, 'item-b', { scalar: true });

		expect(composeFieldName(namedInput, scope)).toBe('tags.1');
		expect(composeFieldName(unnamedNote, scope)).toBe('tags.1');
	});

	test('object array items join nested names, including nested arrays', () => {
		const item = arrayItemScope('contacts', 0, 'contact-a');
		const nestedArray = arrayItemScope('contacts.0.phones', 2, 'phone-c');

		expect(composeFieldName(namedInput, item)).toBe('contacts.0.street');
		expect(composeFieldName({ name: 'number' }, nestedArray)).toBe('contacts.0.phones.2.number');
	});

	test('ids and keys use the instance id, not the current index', () => {
		const first = arrayItemScope('contacts', 0, 'stable-a');
		const afterRemoval = arrayItemScope('contacts', 0, 'stable-b');

		expect(composeFieldId(namedInput, first)).toBe('street_stable-a');
		expect(composeFieldId(namedInput, afterRemoval)).toBe('street_stable-b');
		expect(composeElementKey(namedInput, 0, first)).toBe('stable-a:street');
		expect(composeElementKey(namedInput, 0, afterRemoval)).toBe('stable-b:street');
		expect(composeElementKey(unnamedNote, 4)).toBe('hint_4');
	});

	test('array children without ids keep a positional identity under the item', () => {
		const item = arrayItemScope('contacts', 0, 'item-a');
		const firstInput = { $type: 'input' };
		const secondInput = { $type: 'input' };

		expect(composeElementKey(firstInput, 0, item)).toBe('item-a:input_0');
		expect(composeElementKey(secondInput, 1, item)).toBe('item-a:input_1');
	});

	test('nested object scopes keep the parent instance identity', () => {
		const item = arrayItemScope('contacts', 0, 'item-a');
		const nested = objectFieldScope('contacts.0.address', item);

		expect(composeFieldId({ id: 'street' }, nested)).toBe('street_item-a');
		expect(composeElementKey({ $type: 'input', id: 'street' }, 0, nested)).toBe('item-a:street');
	});

	test('nested arrays compose instance identity onto the parent item', () => {
		const nested = arrayItemScope('contacts.0.phones', 1, 'phone-c', { parentInstanceId: 'item-a' });

		expect(nested.instanceId).toBe('item-a:phone-c');
		expect(composeFieldId({ id: 'number' }, nested)).toBe('number_item-a:phone-c');
		expect(composeElementKey({ $type: 'input' }, 0, nested)).toBe('item-a:phone-c:input_0');
	});
});

describe('the render keys of a list of elements', () => {
	const city = { $type: 'input', name: 'city' };
	const pace = { $type: 'select', id: 'pace-field', name: 'pace' };
	const note = { $type: 'note' };
	const keyOf = (element: object, elements: readonly object[], scope?: FieldScope) =>
		composeElementKeys(elements, scope)[elements.indexOf(element)];

	test('a field keeps its key wherever others are inserted, removed or moved', () => {
		const key = keyOf(city, [city, pace]);

		expect(keyOf(city, [pace, note, city])).toBe(key);
		expect(keyOf(city, [city])).toBe(key);
		expect(composeElementKeys([{ ...city, id: 'given-later' }])).toEqual([key]);
	});

	test('another $type, name or row is another key', () => {
		const [key] = composeElementKeys([city]);

		expect(composeElementKeys([{ ...city, $type: 'select' }])).not.toEqual([key]);
		expect(composeElementKeys([{ ...city, name: 'town' }])).not.toEqual([key]);
		expect(composeElementKeys([city], arrayItemScope('stops', 0, 'row-1'))).not.toEqual(
			composeElementKeys([city], arrayItemScope('stops', 0, 'row-2')),
		);
	});

	test('elements the config does not tell apart still have keys of their own', () => {
		const keys = composeElementKeys([note, city, note, { ...city, label: 'Again' }, city]);

		expect(new Set(keys).size).toBe(5);
	});

	test('the field of a scalar row is named by its row, and is another one once the row holds named fields', () => {
		const scalar = arrayItemScope('stops', 0, 'row-1', { scalar: true });
		const [key] = composeElementKeys([city], scalar);

		expect(composeElementKeys([{ ...city, name: 'town' }], scalar)).toEqual([key]);
		expect(composeElementKeys([city], arrayItemScope('stops', 0, 'row-1'))).not.toEqual([key]);
	});
});

describe('named element tree walk', () => {
	test('composes nested fieldset paths and skips unnamed display elements', () => {
		const street = { $type: 'input', name: 'street', defaultValue: '1 Main' };
		const hint = { $type: 'note', id: 'hint' };
		const address = { $type: 'fieldset', name: 'address', elements: [street, hint] };

		expect(walkNamedElements([address])).toEqual([
			{ path: 'address', element: address, hasChildren: true },
			{ path: 'address.street', element: street, hasChildren: false },
		]);
		expect(collectInitialValues([address])).toEqual({ address: { street: '1 Main' } });
		expect(walkLeafFields([address]).map((node) => node.path)).toEqual(['address.street']);
	});

	test('flattens step element lists in document order', () => {
		expect(
			flattenStepElements([
				{ elements: [{ name: 'first' }] },
				{ elements: [{ name: 'second' }, { name: 'third' }] },
			]),
		).toEqual([{ name: 'first' }, { name: 'second' }, { name: 'third' }]);
	});

	test('keeps array child paths as templates without indices', () => {
		const name = { $type: 'input', name: 'name', defaultValue: 'Ada' };
		const contacts = { $type: 'arrayElements', name: 'contacts', elements: [name] };

		expect(walkNamedElements([contacts]).map((node) => node.path)).toEqual(['contacts', 'contacts.name']);
		expect(walkLeafFields([contacts]).map((node) => node.path)).toEqual(['contacts.name']);
	});

	test('seeds one whole row when an object-array child declares a default', () => {
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			elements: [
				{ $type: 'input', name: 'name', defaultValue: 'Ada' },
				{ $type: 'input', name: 'email' },
			],
		};

		expect(collectInitialValues([contacts].map(normalizeContainerFixture))).toEqual({
			contacts: [{ name: 'Ada', email: '' }],
		});
	});

	test('seeds scalar-array child defaults at the item path', () => {
		const tags = {
			$type: 'arrayElements',
			name: 'tags',
			elements: [{ $type: 'input', name: 'tag', defaultValue: 'Ada' }],
		};

		expect(collectInitialValues([tags].map(normalizeContainerFixture))).toEqual({ tags: ['Ada'] });
	});

	test('uses object item paths for a single child when row defaults are objects', () => {
		const members = {
			$type: 'arrayElements',
			name: 'members',
			initialValues: { role: 'viewer' },
			elements: [{ $type: 'input', name: 'role', defaultValue: 'guest' }],
		};

		expect(
			collectInitialValues([members].map(normalizeContainerFixture), { members: [{ role: 'admin' }, {}] }),
		).toEqual({ members: [{ role: 'admin' }, { role: 'guest' }] });
	});

	test('uses object item paths for a single fieldset child with nested defaults', () => {
		const members = {
			$type: 'arrayElements',
			name: 'members',
			elements: [
				{
					$type: 'fieldSet',
					name: 'address',
					elements: [{ $type: 'input', name: 'street', defaultValue: '1 Main' }],
				},
			],
		};

		expect(collectInitialValues([members].map(normalizeContainerFixture))).toEqual({
			members: [{ address: { street: '1 Main' } }],
		});
	});

	test('seeds minItems rows with nested array rows', () => {
		const phones = {
			$type: 'arrayElements',
			name: 'phones',
			elements: [{ $type: 'input', name: 'number', defaultValue: '555' }],
		};
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			minItems: 2,
			elements: [{ $type: 'input', name: 'name', defaultValue: 'Ada' }, phones],
		};

		expect(collectInitialValues([contacts].map(normalizeContainerFixture))).toEqual({
			contacts: [
				{ name: 'Ada', phones: ['555'] },
				{ name: 'Ada', phones: ['555'] },
			],
		});
	});
});

describe('the priority of config defaults', () => {
	test('a child default fills a copy of a frozen group default, which keeps the keys it gives', () => {
		const parentDefault = Object.freeze({ street: 'parent' });
		const address = normalizeContainerFixture({
			$type: 'fieldSet',
			name: 'address',
			defaultValue: parentDefault,
			elements: [
				{ $type: 'input', name: 'street', defaultValue: 'child' },
				{ $type: 'input', name: 'city', defaultValue: 'Oslo' },
			],
		});

		const values = collectInitialValues([address]);

		expect(values).toEqual({ address: { street: 'parent', city: 'Oslo' } });
		expect(parentDefault).toEqual({ street: 'parent' });
		expect(() => {
			(values.address as Record<string, unknown>).street = 'mutated';
		}).not.toThrow();
	});

	test('an outer group default beats a nested group default key by key, not whole', () => {
		const outer = normalizeContainerFixture({
			$type: 'fieldSet',
			name: 'outer',
			defaultValue: { inner: { a: 'outer', b: 'outer' } },
			elements: [
				{
					$type: 'fieldSet',
					name: 'inner',
					defaultValue: { b: 'inner', c: 'inner' },
					elements: [
						{ $type: 'input', name: 'a' },
						{ $type: 'input', name: 'b' },
						{ $type: 'input', name: 'c' },
					],
				},
			],
		});

		expect(collectInitialValues([outer])).toEqual({ outer: { inner: { a: 'outer', b: 'outer', c: 'inner' } } });
	});

	test('child defaults apply to every row the provider gives, and its explicit values win', () => {
		const contacts = normalizeContainerFixture({
			$type: 'arrayElements',
			name: 'contacts',
			elements: [
				{ $type: 'input', name: 'name', defaultValue: 'Ada' },
				{ $type: 'input', name: 'email' },
			],
		});

		expect(
			collectInitialValues([contacts], {
				contacts: [{ email: 'ada@example.com' }, { name: 'Grace', email: 'grace@example.com' }],
			}),
		).toEqual({
			contacts: [
				{ name: 'Ada', email: 'ada@example.com' },
				{ name: 'Grace', email: 'grace@example.com' },
			],
		});
	});

	test("the rows an outer default gives a list beat its child defaults, which fill every row's missing keys", () => {
		const contacts = normalizeContainerFixture({
			$type: 'arrayElements',
			name: 'contacts',
			minItems: 1,
			initialValues: { phones: [{ num: '1' }, {}] },
			elements: [
				{
					$type: 'arrayElements',
					name: 'phones',
					elements: [
						{ $type: 'input', name: 'num', defaultValue: '2' },
						{ $type: 'input', name: 'ext' },
					],
				},
			],
		});
		const row = { phones: [{ num: '1' }, { num: '2' }] };

		expect(createArrayRowDefault(contacts, false)).toEqual(row);
		expect(collectInitialValues([contacts])).toEqual({ contacts: [row] });
	});

	test('a list takes the rows an outer group default gives it through a group without a default', () => {
		const profile = normalizeContainerFixture({
			$type: 'fieldSet',
			name: 'profile',
			defaultValue: { card: { contacts: [{ email: 'a' }, { note: 'b' }] } },
			elements: [
				{
					$type: 'fieldSet',
					name: 'card',
					elements: [
						{
							$type: 'arrayElements',
							name: 'contacts',
							elements: [
								{ $type: 'input', name: 'email', defaultValue: 'x' },
								{ $type: 'input', name: 'note' },
							],
						},
					],
				},
			],
		});

		expect(collectInitialValues([profile])).toEqual({
			profile: { card: { contacts: [{ email: 'a' }, { email: 'x', note: 'b' }] } },
		});
	});

	test('a dotted child name in a row nests its value, as the field path does', () => {
		const rows = normalizeContainerFixture({
			$type: 'arrayElements',
			name: 'rows',
			elements: [
				{ $type: 'input', name: 'a.b', defaultValue: 'x' },
				{ $type: 'input', name: 'c' },
			],
		});

		expect(createArrayRowDefault(rows, false)).toEqual({ a: { b: 'x' }, c: '' });
	});
});

describe('array row defaults', () => {
	test('returns an independent copy of initialValues for each row', () => {
		const members = {
			$type: 'arrayElements',
			name: 'members',
			initialValues: { tags: ['a'] },
			elements: [{ $type: 'input', name: 'fullName' }],
		};
		const first = createArrayRowDefault(members, false) as { tags: string[] };
		const second = createArrayRowDefault(members, false) as { tags: string[] };

		expect(first.tags).toEqual(['a']);
		expect(first.tags).not.toBe(second.tags);
		expect(first.tags).not.toBe(members.initialValues.tags);
	});

	test('pads provider rows to minItems after the merge, including nested arrays', () => {
		const phones = {
			$type: 'arrayElements',
			name: 'phones',
			minItems: 2,
			elements: [
				{ $type: 'input', name: 'number' },
				{ $type: 'input', name: 'kind', defaultValue: 'mobile' },
			],
		};
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			minItems: 2,
			initialValues: { role: 'user' },
			elements: [{ $type: 'input', name: 'role' }, phones],
		};

		expect(
			collectInitialValues([contacts].map(normalizeContainerFixture), {
				contacts: [{ role: 'admin', phones: [{ number: '1' }] }],
			}),
		).toEqual({
			contacts: [
				{
					role: 'admin',
					phones: [
						{ number: '1', kind: 'mobile' },
						{ number: '', kind: 'mobile' },
					],
				},
				{
					role: 'user',
					phones: [
						{ number: '', kind: 'mobile' },
						{ number: '', kind: 'mobile' },
					],
				},
			],
		});
	});

	test("the row initialValues beat a child's own defaultValue for the keys they give, and child defaults fill the rest", () => {
		const members = {
			$type: 'arrayElements',
			name: 'members',
			initialValues: { role: 'user', email: 'e' },
			elements: [
				{ $type: 'input', name: 'fullName', defaultValue: 'x' },
				{ $type: 'input', name: 'role', defaultValue: 'guest' },
				{ $type: 'input', name: 'email' },
				{ $type: 'input', name: 'phone' },
			],
		};

		expect(createArrayRowDefault(members, false)).toEqual({ fullName: 'x', role: 'user', email: 'e', phone: '' });
	});

	test('uses the single child default as a scalar row', () => {
		const tags = {
			$type: 'arrayElements',
			name: 'tags',
			elements: [{ $type: 'input', name: 'tag', defaultValue: 'Ada' }],
		};

		expect(createArrayRowDefault(tags, true)).toBe('Ada');
		expect(createArrayRowDefault(tags, false)).toEqual({ tag: 'Ada' });
	});
});

test('container semantics come from the registration rather than the widget name', () => {
	const engine = createFormEngine({
		elements: [
			defineInput({
				childPaths: [{ keys: ['elements'], list: true }],
				$type: 'rows',
				containerKind: 'array',
				schema: z.looseObject({
					$type: z.literal('rows'),
					elements: z.optional(z.array(z.looseObject({ $type: z.string() }))),
				}),
				metadata: { name: 'Rows', category: 'input' },
				render: (_props: Record<string, unknown>) => null,
			}),
			defineInput({
				value: anyValue,
				$type: 'text',
				schema: z.looseObject({ $type: z.literal('text') }),
				metadata: { name: 'Text', category: 'input' },
				render: (_props: Record<string, unknown>) => null,
			}),
		],
	});
	const rows = engine.validateElement({
		$type: 'rows',
		name: 'tags',
		minItems: 2,
		elements: [{ $type: 'text', name: 'ignored', defaultValue: 'seed' }],
	});
	expect(collectInitialValues([rows])).toEqual({ tags: ['seed', 'seed'] });
	expect(walkLeafFields([rows]).map(({ path }) => path)).toEqual(['tags']);
	expect(Object.keys(rows)).not.toContain('containerKind');
	const validatedForm = engine.validateForm({
		id: 'rows',
		steps: [
			{
				id: 'step',
				title: 'Step',
				elements: [
					{
						$type: 'rows',
						name: 'tags',
						elements: [{ $type: 'text', name: 'ignored', defaultValue: 'seed' }],
					},
				],
			},
		],
	});
	const normalizedRows = validatedForm.steps[0].elements[0];
	expect(normalizedRows).toBeDefined();
	expect(getElementContainerKind(normalizedRows)).toBe('array');
});

test('revalidation replaces container semantics on a normalized element', () => {
	const element = markNormalizedElementConfig({ $type: 'rows', name: 'tags' }, 'array');
	const revalidated = markNormalizedElementConfig(element, 'object');

	expect(revalidated).not.toBe(element);
	expect(getElementContainerKind(revalidated)).toBe('object');
	expect(Object.keys(revalidated)).toEqual(['$type', 'name']);
	expect(markNormalizedElementConfig(element)).toBe(element);
	expect(getElementContainerKind(markNormalizedElementConfig(element))).toBe('array');
});

test('revalidation keeps or replaces whether an element holds a value of its own', () => {
	const element = markNormalizedElementConfig({ $type: 'note', name: 'send' }, undefined, false);

	expect(holdsOwnValue(element)).toBe(false);
	expect(markNormalizedElementConfig(element)).toBe(element);
	const revalidated = markNormalizedElementConfig(element, undefined, () => z.string());
	expect(revalidated).not.toBe(element);
	expect(holdsOwnValue(revalidated)).toBe(true);
	expect(holdsOwnValue({ $type: 'note', name: 'raw' })).toBe(true);
});
