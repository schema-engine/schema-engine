import { describe, expect, test } from 'vitest';
import { toMaskDefinitions } from '@/lib/mask-options';

describe('mask options', () => {
	test('turns the regular-expression sources of the config into the definitions masking takes', () => {
		expect(toMaskDefinitions({ x: '[0-9]' })).toEqual({ x: /[0-9]/u });
		expect(toMaskDefinitions({ x: /[a-f]/ })).toEqual({ x: /[a-f]/ });
	});

	test('reads a source as a Unicode-mode regular expression, as the built-in slots', () => {
		const upper = toMaskDefinitions({ A: '\\p{Lu}' })?.A;
		expect(upper?.test('Ä')).toBe(true);
		expect(upper?.test('a')).toBe(false);
		expect(upper?.test('p')).toBe(false);
	});

	test('has none when the config has none', () => {
		expect(toMaskDefinitions(undefined)).toBeUndefined();
	});
});
