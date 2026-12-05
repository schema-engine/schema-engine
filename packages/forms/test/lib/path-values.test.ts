import { describe, expect, test } from 'vitest';
import {
	expandContainerParentPaths,
	expandFieldTemplatePaths,
	getValueAtPath,
	mergeDefaults,
	setValueAtPath,
} from '@/lib/path-values';

describe('path-values', () => {
	test('expands array templates against live values', () => {
		expect(expandFieldTemplatePaths({ contacts: [{ name: 'Ada' }, { name: 'Grace' }] }, 'contacts.name')).toEqual([
			'contacts.0.name',
			'contacts.1.name',
		]);
	});

	test('keeps missing child paths for each live array row', () => {
		expect(
			expandFieldTemplatePaths({ contacts: [{ email: 'ada@example.com' }, { name: 'Grace' }] }, 'contacts.email'),
		).toEqual(['contacts.0.email', 'contacts.1.email']);
	});

	test('keeps own undefined child paths for each live array row', () => {
		expect(expandFieldTemplatePaths({ contacts: [{ email: undefined }] }, 'contacts.email')).toEqual([
			'contacts.0.email',
		]);
	});

	test('does not expand child fields when a live array has no rows', () => {
		expect(expandFieldTemplatePaths({ contacts: [] }, 'contacts.email')).toEqual([]);
	});

	test('preserves an array field path when the field has no rows', () => {
		expect(expandFieldTemplatePaths({ languages: [] }, 'languages')).toEqual(['languages']);
		expect(expandFieldTemplatePaths({ languages: ['en', 'es'] }, 'languages')).toEqual(['languages']);
	});

	test('expands a terminal parent array for nested container fields', () => {
		expect(expandContainerParentPaths({ contacts: [{}, {}] }, 'contacts')).toEqual(['contacts.0', 'contacts.1']);
		expect(expandContainerParentPaths({ contacts: [] }, 'contacts')).toEqual([]);
	});

	test('keeps the template when the value tree has no match yet', () => {
		expect(expandFieldTemplatePaths({}, 'email')).toEqual(['email']);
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
});

test('deep merges preserve non-plain values by reference', () => {
	class Model {
		constructor(readonly value: string) {}
	}
	const model = new Model('replacement');
	expect(mergeDefaults({ profile: { previous: true } }, { profile: model }).profile).toBe(model);
});
