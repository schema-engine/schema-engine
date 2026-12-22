import { describe, expect, test } from 'vitest';
import { focusStep } from '@/browser';

describe('focusStep', () => {
	test('is exported for renderers, and does nothing without a root', () => {
		expect(() => focusStep(null, 'details')).not.toThrow();
	});
});
