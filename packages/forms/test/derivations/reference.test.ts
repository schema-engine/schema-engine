import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { DerivationInputsSchema, isDerivedReference, readReferencePath } from '@/derivations/reference';

describe('isDerivedReference', () => {
	test.each([{ $from: 'sum' }, { $from: 'sum', path: 'peak.capital' }])('%j is a reference', (value) => {
		expect(isDerivedReference(value)).toBe(true);
	});

	test.each([
		'sum',
		null,
		['sum'],
		{},
		{ $from: '' },
		{ $from: 3 },
		{ $from: 'sum', path: '' },
		{ $from: 'sum', path: 3 },
		{ $from: 'sum', other: 1 },
	])('%j is not', (value) => {
		expect(isDerivedReference(value)).toBe(false);
	});
});

describe('readReferencePath', () => {
	const value = { peak: { capital: 7 }, series: [{ year: 1 }], zero: 0, none: null };

	test('reads members of objects and arrays', () => {
		expect(readReferencePath(value, 'peak.capital')).toEqual({ found: true, value: 7 });
		expect(readReferencePath(value, 'series.0.year')).toEqual({ found: true, value: 1 });
		expect(readReferencePath(value, 'zero')).toEqual({ found: true, value: 0 });
		expect(readReferencePath(value, 'none')).toEqual({ found: true, value: null });
	});

	test.each([
		'missing',
		'peak.depth',
		'series.3',
		'zero.deeper',
		'none.deeper',
		'toString',
		'__proto__',
		'peak.constructor',
	])('%s names no member', (path) => {
		expect(readReferencePath(value, path)).toEqual({ found: false });
	});

	test('a primitive has no members', () => {
		expect(readReferencePath(5, 'x')).toEqual({ found: false });
	});
});

describe('DerivationInputsSchema', () => {
	test('takes field paths and references', () => {
		expect(
			z.safeParse(DerivationInputsSchema, {
				age: 'age',
				years: { $from: 'left' },
				peak: { $from: 'p', path: 'a.b' },
			}).success,
		).toBe(true);
	});

	test.each([
		{ age: '' },
		{ age: 3 },
		{ age: { $from: 3 } },
		{ age: { $from: 'x', pth: 'y' } },
		{ age: { path: 'y' } },
		'age',
	])('%j is refused', (value) => {
		expect(z.safeParse(DerivationInputsSchema, value).success).toBe(false);
	});
});
