import { describe, expect, expectTypeOf, test } from 'vitest';
import * as z from 'zod/mini';
import { debounceSchema, type Debounce } from '@schema-engine/actions';
import { safeParseStandardSchema } from '@schema-engine/registry';
import { FormDebounceSchema } from '@/actions/triggers';

describe('the debounce of a form trigger', () => {
	test('accepts and refuses what the debounce of @schema-engine/actions does', () => {
		const values: unknown[] = [
			0,
			300,
			-1,
			Infinity,
			'300',
			null,
			[300],
			{},
			{ wait: 300 },
			{ wait: 300, maxWait: 300 },
			{ wait: 300, maxWait: 100 },
			{ wait: 300, maxWait: -1 },
			{ wait: '1' },
			{ wait: 300, extra: 1 },
			2147483647,
			2147483648,
			{ wait: 2147483648 },
			{ wait: 300, maxWait: 2147483648 },
		];

		expect(values.map((value) => z.safeParse(FormDebounceSchema, value).success)).toEqual(
			values.map((value) => safeParseStandardSchema(debounceSchema, value).success),
		);
	});

	test('is a Debounce, and a Debounce is what it takes', () => {
		expectTypeOf<z.output<typeof FormDebounceSchema>>().toExtend<Debounce>();
		expectTypeOf<Debounce>().toExtend<z.input<typeof FormDebounceSchema>>();
	});
});
