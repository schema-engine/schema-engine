import { describe, expect, test } from 'vitest';
import {
	expandContainerParentPaths,
	expandFieldTemplatePaths,
	getValueAtPath,
	mergeDefaults,
	setValueAtPath,
} from '@/lib/path-values';

describe('path-values', () => {
	const contacts = new Set(['contacts']);

	test('expands array templates against live values', () => {
		expect(
			expandFieldTemplatePaths({ contacts: [{ name: 'Ada' }, { name: 'Grace' }] }, 'contacts.name', contacts),
		).toEqual(['contacts.0.name', 'contacts.1.name']);
	});

	test('keeps missing child paths for each live array row', () => {
		expect(
			expandFieldTemplatePaths(
				{ contacts: [{ email: 'ada@example.com' }, { name: 'Grace' }] },
				'contacts.email',
				contacts,
			),
		).toEqual(['contacts.0.email', 'contacts.1.email']);
	});

	test('keeps own undefined child paths for each live array row', () => {
		expect(expandFieldTemplatePaths({ contacts: [{ email: undefined }] }, 'contacts.email', contacts)).toEqual([
			'contacts.0.email',
		]);
	});

	test('does not expand child fields when a live array has no rows', () => {
		expect(expandFieldTemplatePaths({ contacts: [] }, 'contacts.email', contacts)).toEqual([]);
	});

	test('preserves an array field path when the field has no rows', () => {
		expect(expandFieldTemplatePaths({ languages: [] }, 'languages', new Set(['languages']))).toEqual(['languages']);
		expect(expandFieldTemplatePaths({ languages: ['en', 'es'] }, 'languages', new Set(['languages']))).toEqual([
			'languages',
		]);
	});

	test('expands a terminal parent array for nested container fields', () => {
		expect(expandContainerParentPaths({ contacts: [{}, {}] }, 'contacts', contacts)).toEqual([
			'contacts.0',
			'contacts.1',
		]);
		expect(expandContainerParentPaths({ contacts: [] }, 'contacts', contacts)).toEqual([]);
	});

	test('keeps the template when the value tree has no match yet', () => {
		expect(expandFieldTemplatePaths({}, 'email', new Set())).toEqual(['email']);
	});

	test('expands a list inside rows by each outer row, and gives an absent outer list no paths', () => {
		const lists = new Set(['orders', 'orders.items']);

		expect(expandFieldTemplatePaths({ orders: [{}, { items: [{}] }] }, 'orders.items.qty', lists)).toEqual([
			'orders.1.items.0.qty',
		]);
		expect(expandFieldTemplatePaths({}, 'orders.items.qty', lists)).toEqual([]);
	});

	test('gives nothing below a list a path when the list holds no array, at any depth, and keeps a group path', () => {
		const lists = new Set(['contacts', 'address.lines']);

		expect(expandFieldTemplatePaths({}, 'contacts.email', lists)).toEqual([]);
		expect(expandFieldTemplatePaths({ contacts: null }, 'contacts.email', lists)).toEqual([]);
		expect(expandFieldTemplatePaths({}, 'address.lines.text', lists)).toEqual([]);
		expect(expandFieldTemplatePaths({ address: {} }, 'address.lines.text', lists)).toEqual([]);
		expect(expandFieldTemplatePaths({}, 'address.street', lists)).toEqual(['address.street']);
		expect(expandFieldTemplatePaths({}, 'contacts', lists)).toEqual(['contacts']);
		expect(expandContainerParentPaths({}, 'contacts', lists)).toEqual([]);
	});

	test('merges user defaults over the config values, keeping the keys they do not give', () => {
		expect(
			mergeDefaults(
				{ name: 'Ada', profile: { name: 'Ada', email: 'ada@example.com' } },
				{ name: 'Grace', profile: { email: 'override@example.com' } },
			),
		).toEqual({ name: 'Grace', profile: { name: 'Ada', email: 'override@example.com' } });
	});

	test('copies the user defaults, so the result can be written', () => {
		const userDefaults = Object.freeze({ profile: Object.freeze({ email: 'a@example.com' }) });

		const result = mergeDefaults({}, userDefaults);

		expect(() => {
			(result.profile as Record<string, unknown>).email = 'mutated';
		}).not.toThrow();
		expect(userDefaults.profile.email).toBe('a@example.com');
	});

	test('rejects prototype-polluting path keys on write', () => {
		expect(() => setValueAtPath({}, '__proto__.polluted', true)).toThrow(/__proto__/);
		expect(() => setValueAtPath({}, 'constructor', true)).toThrow(/constructor/);
		expect(getValueAtPath({ __proto__: { polluted: true } }, '__proto__.polluted')).toBeUndefined();
	});

	test('keeps a $ key in a value, since only field names reserve the root anchor', () => {
		expect(setValueAtPath({}, 'query.$', 1)).toEqual({ query: { $: 1 } });
		expect(getValueAtPath({ query: { $: 1 } }, 'query.$')).toBe(1);
	});
});

test('a row index in a path addresses that row only, as a rendered path does', () => {
	const values = { orders: [{ items: [{ qty: 1 }, { qty: 2 }] }, { items: [] }] };
	const lists = new Set(['orders', 'orders.items']);

	expect(expandFieldTemplatePaths(values, 'orders.0.items.qty', lists)).toEqual([
		'orders.0.items.0.qty',
		'orders.0.items.1.qty',
	]);
	expect(expandFieldTemplatePaths(values, 'orders.0.items.1.qty', lists)).toEqual(['orders.0.items.1.qty']);
	expect(expandFieldTemplatePaths(values, 'orders.1.items', lists)).toEqual(['orders.1.items']);
	expect(expandContainerParentPaths(values, 'orders.1', lists)).toEqual(['orders.1']);
	expect(expandFieldTemplatePaths({ tags: ['a', 'b'] }, 'tags.1', new Set())).toEqual(['tags.1']);
	expect(expandFieldTemplatePaths({ orders: [] }, 'orders.0.ref', new Set())).toEqual(['orders.0.ref']);
});

test('deep merges preserve non-plain values by reference', () => {
	class Model {
		constructor(readonly value: string) {}
	}
	const model = new Model('replacement');
	expect(mergeDefaults({ profile: { previous: true } }, { profile: model }).profile).toBe(model);
});
