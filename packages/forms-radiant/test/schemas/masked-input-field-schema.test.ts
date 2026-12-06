import { describe, expect, test } from 'vitest';
import {
	MaskedInputFieldSchema,
	maskedInputFieldExample,
	type MaskedInputFieldConfig,
} from '../../src/elements/inputs/form-masked-input.types';

describe('Masked input field schema', () => {
	test('validates a complete configuration', () => {
		const config: MaskedInputFieldConfig = {
			$type: 'masked-input',
			id: 'code',
			name: 'code',
			label: 'Code',
			mask: 'XX-00 0000',
			unmask: true,
			definitions: { X: '[A-F]' },
			inputMode: 'text',
			autoComplete: 'off',
		};

		const result = MaskedInputFieldSchema.safeParse(config);
		expect(result.success).toBe(true);
	});

	test('validates the documented example', () => {
		expect(MaskedInputFieldSchema.safeParse(maskedInputFieldExample).success).toBe(true);
	});

	test('requires a mask pattern', () => {
		const result = MaskedInputFieldSchema.safeParse({
			$type: 'masked-input',
			id: 'no-mask',
			name: 'noMask',
		});
		expect(result.success).toBe(false);
	});

	test('rejects invalid inputMode values', () => {
		const result = MaskedInputFieldSchema.safeParse({
			$type: 'masked-input',
			id: 'bad-mode',
			name: 'badMode',
			mask: '0000',
			inputMode: 'invalid',
		});
		expect(result.success).toBe(false);
	});

	test('rejects the removed typed unmask mode on its key', () => {
		const result = MaskedInputFieldSchema.safeParse({
			$type: 'masked-input',
			id: 'typed',
			name: 'typed',
			mask: '0000',
			unmask: 'typed',
		});
		expect(result.success).toBe(false);
		if (!result.success) {
			expect(result.error.issues.map((issue) => issue.path.join('.'))).toEqual(['unmask']);
		}
	});

	test('refuses a document that still sets lazy, overwrite or placeholderChar', () => {
		const result = MaskedInputFieldSchema.safeParse({
			$type: 'masked-input',
			id: 'old',
			name: 'old',
			mask: '0000',
			lazy: false,
			overwrite: true,
			placeholderChar: '_',
		});
		expect(result.error?.issues).toMatchObject([
			{ code: 'unrecognized_keys', keys: ['lazy', 'overwrite', 'placeholderChar'] },
		]);
	});
});
