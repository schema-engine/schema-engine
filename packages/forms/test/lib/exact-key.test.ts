import { describe, expect, test } from 'vitest';
import { exactKey } from '@/lib/exact-key';

describe('exactKey', () => {
	test('writes the members in key order, so one object written two ways is one key', () => {
		expect(exactKey({ age: 40, salary: { b: 1, a: [2, { d: 1, c: 2 }] } })).toBe(
			exactKey({ salary: { a: [2, { c: 2, d: 1 }], b: 1 }, age: 40 }),
		);
		expect(exactKey({ age: 40 })).not.toBe(exactKey({ age: 41 }));
		expect(exactKey({ a: '1' })).not.toBe(exactKey({ a: 1 }));
	});

	test('has no key for a value it cannot write down', () => {
		expect(exactKey({ n: 1n })).toBeUndefined();
		const loop: Record<string, unknown> = {};
		loop.self = loop;
		expect(exactKey(loop)).toBeUndefined();
	});

	test.each([
		['a Map', { m: new Map([[1, 2]]) }],
		['a Set', { s: new Set([1]) }],
		['a File', { f: new File(['a'], 'a.txt') }],
		['a Date', { d: new Date(0) }],
		['an instance of a class', { c: new (class Money {})() }],
		['NaN', { n: Number.NaN }],
		['Infinity', { n: Number.POSITIVE_INFINITY }],
		['negative zero', { n: -0 }],
		['a member that is undefined', { n: undefined }],
		['a function', { f: () => 1 }],
		['a symbol', { s: Symbol('s') }],
		['a symbol key', { [Symbol('approved')]: true }],
		['a hidden member', Object.defineProperty({}, 'approved', { value: true })],
		['a list with a hole', { list: Array(1) }],
		['a list with a named property', { list: Object.assign([1], { approved: true }) }],
		['one in a list', { list: [1, new Map()] }],
	])(
		'has no key for %s, which JSON would write as something else, so its answer is never cached or shared',
		(_name, value) => {
			expect(exactKey(value)).toBeUndefined();
		},
	);

	test('writes a plain record from the container, with no prototype, as one with the same members', () => {
		const map = Object.assign(Object.create(null) as Record<string, unknown>, { a: 1, b: [true, null, 'x'] });
		expect(exactKey(map)).toBe(exactKey({ b: [true, null, 'x'], a: 1 }));
		expect(exactKey(map)).toBeDefined();
	});

	test('writes the same object met twice as it is, since only a cycle has no text', () => {
		const shared = { a: 1 };
		expect(exactKey({ x: shared, y: shared })).toBe(exactKey({ x: { a: 1 }, y: { a: 1 } }));
	});
});
