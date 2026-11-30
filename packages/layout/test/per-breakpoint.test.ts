import { describe, expect, test } from 'vitest';
import * as z from 'zod';
import * as zm from 'zod/mini';
import { perBreakpoint } from '@/index';
import { CASCADE_SLOTS } from '@/lib/grid-placement';

describe('perBreakpoint', () => {
	const Entry = z.object({ columns: z.number() });
	const Responsive = zm.optional(perBreakpoint(Entry));

	test('accepts an entry for each breakpoint and for the default', () => {
		const document = {
			default: { columns: 1 },
			sm: { columns: 2 },
			md: { columns: 3 },
			lg: { columns: 4 },
			xl: { columns: 5 },
			'2xl': { columns: 6 },
		};
		expect(zm.safeParse(Responsive, document).data).toEqual(document);
		expect(zm.safeParse(Responsive, undefined).success).toBe(true);
	});

	test('rejects a breakpoint it does not know, and an entry its schema rejects', () => {
		expect(zm.safeParse(Responsive, { huge: { columns: 1 } }).success).toBe(false);
		expect(zm.safeParse(Responsive, { md: { columns: 'x' } }).success).toBe(false);
	});

	test('names every slot of the cascade, so it cannot drift from the stylesheet', () => {
		expect(Object.keys(perBreakpoint(zm.string()).shape)).toEqual([...CASCADE_SLOTS]);
	});
});
