import { describe, expect, test } from 'vitest';
import { MaskedInputFieldSchema, maskedInputFieldExample } from '../../src/default-elements';

const field = (extra: Record<string, unknown>) => ({ $type: 'masked-input', id: 'm', name: 'm', ...extra });

const issuePaths = (config: Record<string, unknown>) => {
	const result = MaskedInputFieldSchema.safeParse(config);
	return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('the masked-input contract', () => {
	test('accepts the documented example and a mask over the grammar', () => {
		expect(MaskedInputFieldSchema.safeParse(maskedInputFieldExample).success).toBe(true);
		for (const mask of [
			'(000) 000-0000',
			'aa00 0000',
			'+{7} 000',
			'+{38}0 000',
			'{AB}-00',
			'0{5}0',
			'000[-00]',
			'\\0\\{00',
			'\\`00',
			'***',
		]) {
			expect(MaskedInputFieldSchema.safeParse(field({ mask })).success, mask).toBe(true);
		}
	});

	test('accepts a slot character a definition adds, outside braces', () => {
		const config = field({ mask: 'XX-00', definitions: { X: '[A-F]' } });

		expect(MaskedInputFieldSchema.safeParse(config).success).toBe(true);
		expect(issuePaths(field({ mask: '{X}-00', definitions: { X: '[A-F]' } }))).toEqual(['mask']);
	});

	test.each([
		['+{380}', 'a slot character in braces'],
		['{a}0', 'a letter slot in braces'],
		['{*}0', 'an any-character slot in braces'],
		['00[0[0]]', 'a nested optional section'],
		['00`00', 'a backtick'],
		['{AB', 'an unclosed brace'],
		['00[0', 'an unclosed bracket'],
		['00]', 'a stray closing bracket'],
		['00}', 'a stray closing brace'],
		['0[{7}]0', 'braces in an optional section'],
		['{[}0', 'a bracket in braces'],
		['00\\', 'a trailing escape'],
	])('rejects %s (%s) with an issue on mask that names the construct', (mask) => {
		const result = MaskedInputFieldSchema.safeParse(field({ mask }));

		expect(result.success).toBe(false);
		if (!result.success) {
			const [issue] = result.error.issues;
			expect(issue?.path).toEqual(['mask']);
			expect(issue?.message).toContain('mask');
		}
	});

	test('names the construct in the message', () => {
		const result = MaskedInputFieldSchema.safeParse(field({ mask: '+{380}' }));

		expect(result.success ? '' : result.error.issues[0]?.message).toContain('slot character "0" inside braces');
	});

	test('has no other keys than the shared grammar needs', () => {
		const shape = Object.keys(MaskedInputFieldSchema.shape);

		for (const removed of ['lazy', 'overwrite', 'placeholderChar']) expect(shape).not.toContain(removed);
		expect(shape).toEqual(expect.arrayContaining(['mask', 'unmask', 'definitions', 'inputMode']));
	});

	test('rejects unmask "typed" on its key', () => {
		expect(issuePaths(field({ mask: '0000', unmask: 'typed' }))).toEqual(['unmask']);
		expect(MaskedInputFieldSchema.safeParse(field({ mask: '0000', unmask: true })).success).toBe(true);
	});

	test('parses a document that still sets lazy, overwrite or placeholderChar, and ignores them', () => {
		const result = MaskedInputFieldSchema.safeParse(
			field({ mask: '0000', lazy: false, overwrite: true, placeholderChar: '_' }),
		);

		expect(result.success).toBe(true);
	});

	test('rejects a definition that is not one character or a regular expression', () => {
		expect(issuePaths(field({ mask: '00', definitions: { XY: '[A-F]' } }))).toEqual(['definitions.XY']);
		expect(issuePaths(field({ mask: '00', definitions: { X: '[' } }))).toEqual(['definitions.X']);
		expect(issuePaths(field({ mask: '00', definitions: { '{': '[A-F]' } }))).toEqual(['definitions.{']);
	});
});
