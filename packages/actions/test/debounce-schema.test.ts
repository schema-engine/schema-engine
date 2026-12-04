import { describe, expect, test } from 'vitest';
import { safeParseStandardSchema } from '@schema-engine/registry';
import { debounceSchema } from '../src/debounce';

const check = (value: unknown) => safeParseStandardSchema(debounceSchema, value);

describe('debounceSchema', () => {
	test.each([
		0,
		300,
		1.5,
		2147483647,
		{ wait: 300 },
		{ wait: 300, maxWait: 300 },
		{ wait: 0, maxWait: 1000 },
		{ wait: 0, maxWait: 2147483647 },
	])('accepts %j and returns it as it is', (value) => {
		expect(check(value)).toEqual({ success: true, data: value });
	});

	test.each([
		['a negative delay', -1],
		['a number that is not finite', Infinity],
		['a string', '300'],
		['null', null],
		['an array', [300]],
		['an object without a wait', {}],
		['a wait that is not a number', { wait: '1' }],
		['a maxWait below the wait', { wait: 300, maxWait: 100 }],
		['a maxWait that is not a delay', { wait: 300, maxWait: -1 }],
		['a delay above the largest a timer takes', 2147483648],
		['a wait above the largest a timer takes', { wait: 2147483648 }],
		['a maxWait above the largest a timer takes', { wait: 300, maxWait: 2147483648 }],
	])('refuses %s', (_name, value) => {
		expect(check(value).success).toBe(false);
	});

	test('reports a bad key of the object where it is', () => {
		const result = check({ wait: 300, maxWait: 100, delay: 5 });

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error.issues.map((issue) => issue.path)).toEqual([['delay'], ['maxWait']]);
	});
});
