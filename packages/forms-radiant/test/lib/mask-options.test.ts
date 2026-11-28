import { describe, expect, test } from 'vitest';
import { toMaskDefinitions } from '@/lib/mask-options';

describe('mask options', () => {
	test('turns the regular-expression sources of the config into the definitions masking takes', () => {
		expect(toMaskDefinitions({ x: '[0-9]' })).toEqual({ x: /[0-9]/ });
		expect(toMaskDefinitions({ x: /[a-f]/ })).toEqual({ x: /[a-f]/ });
	});

	test('has none when the config has none', () => {
		expect(toMaskDefinitions(undefined)).toBeUndefined();
	});
});
