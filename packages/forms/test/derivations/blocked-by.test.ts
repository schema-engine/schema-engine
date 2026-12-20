import { describe, expect, test } from 'vitest';
import { blockedBy } from '@/derivations/derived-store';
import { ABSENT } from '@/derivations/evaluate';
import type { DerivedResult } from '@/derivations/types';

const ready: DerivedResult = { status: 'ready', value: 1 };
const pending: DerivedResult = { status: 'pending', value: undefined };
const failed: DerivedResult = { status: 'error', value: undefined, issues: [] };

describe('what the results a derivation reads decide before it runs', () => {
	test('ready results decide nothing', () => {
		expect(blockedBy([ready, ready])).toBeUndefined();
		expect(blockedBy([])).toBeUndefined();
	});

	test('a pending result makes the dependent pending', () => {
		expect(blockedBy([ready, pending])).toBe('pending');
	});

	test('an error result makes the dependent an error, even beside a pending one', () => {
		expect(blockedBy([pending, failed])).toBe('error');
		expect(blockedBy([failed, ready])).toBe('error');
	});

	test('an idle result leaves the dependent without an input, and yields to pending and error', () => {
		expect(blockedBy([ABSENT, ready])).toBe('idle');
		expect(blockedBy([ABSENT, pending])).toBe('pending');
		expect(blockedBy([ABSENT, failed])).toBe('error');
	});
});
