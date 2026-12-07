import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '../../src/engine/create-form-engine';
import { createFormStateContainer } from '../../src/state-container/create-form-state-container';
import {
	fitsMask,
	MaskedInputElementContract,
	MaskedInputFieldSchema,
	maskedInputConfigCheck,
	maskedInputFieldExample,
	maskedInputFieldValue,
} from '../../src/default-elements';
import { maskedInputBehaviour } from './masked-input-behaviour';

const field = (extra: Record<string, unknown>) => ({ $type: 'masked-input', id: 'm', name: 'm', ...extra });
const card = (extra: Record<string, unknown>) => ({ $type: 'card-number', name: 'card', ...extra });

const { schema } = MaskedInputElementContract;

const issuePaths = (config: Record<string, unknown>) => {
	const result = schema.safeParse(config);
	return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('a host extension of the masked-input config', () => {
	const CardNumberSchema = z
		.extend(MaskedInputFieldSchema, { $type: z.literal('card-number'), brand: z.optional(z.string()) })
		.check(maskedInputConfigCheck);

	test('takes the new $type and key', () => {
		expect(CardNumberSchema.safeParse(card({ mask: '0000 0000', brand: 'visa' })).success).toBe(true);
	});

	test('keeps the mask issues of the contract', () => {
		for (const keys of [{ mask: '+{7} 000' }, { mask: '00', definitions: { XY: '[A-F]' } }]) {
			const issues = schema.safeParse(field(keys)).error?.issues;
			expect(issues).toHaveLength(1);
			expect(CardNumberSchema.safeParse(card(keys)).error?.issues).toEqual(issues);
		}
		expect(CardNumberSchema.safeParse(card({ mask: '---' })).error?.issues).toEqual([
			expect.objectContaining({
				path: ['mask'],
				params: expect.objectContaining({ code: 'forms/mask-pattern' }),
			}),
		]);
	});

	test('still refuses an unknown key', () => {
		expect(CardNumberSchema.safeParse(card({ mask: '0000', lazy: true })).error?.issues).toMatchObject([
			{ code: 'unrecognized_keys', keys: ['lazy'] },
		]);
	});
});

describe('the masked-input contract', () => {
	test('accepts the documented example and a mask over the grammar', () => {
		expect(schema.safeParse(maskedInputFieldExample).success).toBe(true);
		for (const mask of [
			'0000 0000 0000 0000',
			'00/00',
			'000-00',
			'aa00 0000',
			'(000) 000-0000',
			'+00000000000',
			'***',
			'0000`0000',
			'\\0\\{00',
			'\\[00\\]',
		]) {
			expect(schema.safeParse(field({ mask })).success, mask).toBe(true);
		}
	});

	test('accepts a slot character a definition adds', () => {
		expect(schema.safeParse(field({ mask: 'XX-00', definitions: { X: '[A-F]' } })).success).toBe(true);
	});

	test.each([
		['+{7} 000', 'fixed text', '"{"'],
		['+{380}', 'fixed text', '"{"'],
		['000[-00]', 'an optional section', '"["'],
		['00[0[0]]', 'a nested optional section', '"["'],
		['{AB', 'an unclosed brace', '"{"'],
		['00[0', 'an unclosed bracket', '"["'],
		['00]', 'a stray closing bracket', '"]"'],
		['00}', 'a stray closing brace', '"}"'],
		['{X}-00', 'braces around a slot character', '"{"'],
		['00\n00', 'a line feed', 'line break'],
		['00\r00', 'a carriage return', 'line break'],
		['00\\\n00', 'an escaped line feed', 'line break'],
	])('rejects %s (%s) with an issue on mask that names the character', (mask, _what, named) => {
		const result = schema.safeParse(field({ mask, definitions: { X: '[A-F]' } }));

		expect(result.success).toBe(false);
		if (!result.success) {
			const [issue] = result.error.issues;
			expect(issue?.path).toEqual(['mask']);
			expect(issue?.message).toContain('mask');
			expect(issue?.message).toContain(named);
		}
	});

	test('accepts the separators U+2028 and U+2029, which a single-line input holds', () => {
		expect(schema.safeParse(field({ mask: '00\u202800\u202900' })).success).toBe(true);
	});

	test.each(['', '---', '\\0'])('rejects the slotless mask "%s" on mask', (mask) => {
		const result = schema.safeParse(field({ mask }));
		expect(result.success ? [] : result.error.issues).toEqual([
			expect.objectContaining({ path: ['mask'], message: expect.stringContaining('at least one slot') }),
		]);
	});

	test('rejects an astral definition key on that key', () => {
		const result = schema.safeParse(field({ mask: '🟢0', definitions: { '🟢': '[A-Z]' } }));
		expect(result.success ? [] : result.error.issues).toEqual([
			expect.objectContaining({
				path: ['definitions', '🟢'],
				message: expect.stringContaining('Basic Multilingual Plane'),
			}),
		]);
	});

	test('reports only the astral definition key when it is the only would-be slot of the mask', () => {
		const result = schema.safeParse(field({ mask: '🟢', definitions: { '🟢': '[A-Z]' } }));
		expect(result.success ? [] : result.error.issues).toEqual([
			expect.objectContaining({
				path: ['definitions', '🟢'],
				message: expect.stringContaining('Basic Multilingual Plane'),
			}),
		]);
	});

	test('rejects a trailing escape', () => {
		expect(issuePaths(field({ mask: '00\\' }))).toEqual(['mask']);
	});

	test('tells a pattern author how to write a separator', () => {
		const result = schema.safeParse(field({ mask: '+{7} 000' }));

		expect(result.success ? '' : result.error.issues[0]?.message).toContain('escape it with "\\{"');
	});

	test('has no other keys than the shared grammar needs', () => {
		const shape = Object.keys(MaskedInputFieldSchema.shape);

		for (const removed of ['lazy', 'overwrite', 'placeholderChar']) expect(shape).not.toContain(removed);
		expect(shape).toEqual(expect.arrayContaining(['mask', 'unmask', 'definitions', 'inputMode']));
	});

	test('rejects unmask "typed" on its key', () => {
		expect(issuePaths(field({ mask: '0000', unmask: 'typed' }))).toEqual(['unmask']);
		expect(schema.safeParse(field({ mask: '0000', unmask: true })).success).toBe(true);
	});

	test('refuses a document that still sets lazy, overwrite or placeholderChar', () => {
		for (const removed of ['lazy', 'overwrite', 'placeholderChar']) {
			const result = schema.safeParse(field({ mask: '0000', [removed]: true }));
			expect(result.error?.issues, removed).toMatchObject([{ code: 'unrecognized_keys', keys: [removed] }]);
		}
	});

	test('rejects a definition that is not one character or a regular expression', () => {
		expect(issuePaths(field({ mask: '00', definitions: { XY: '[A-F]' } }))).toEqual(['definitions.XY']);
		expect(issuePaths(field({ mask: '00', definitions: { X: '[' } }))).toEqual(['definitions.X']);
		expect(issuePaths(field({ mask: '00', definitions: { '{': '[A-F]' } }))).toEqual(['definitions.{']);
		expect(issuePaths(field({ mask: '00', definitions: { '[': '[A-F]' } }))).toEqual(['definitions.[']);
	});

	test('the behaviour table runs only patterns the contract accepts, under distinct names', () => {
		for (const { mask, definitions } of maskedInputBehaviour) {
			expect(schema.safeParse(field({ mask, definitions })).success, mask).toBe(true);
		}
		const names = maskedInputBehaviour.map((behaviour) => behaviour.name);
		expect(new Set(names).size).toBe(names.length);
	});

	test('the value declaration reads the display and the unmasked value of every behaviour case alike', () => {
		for (const { name, mask, definitions, shown, unmasked } of maskedInputBehaviour) {
			const masked = maskedInputFieldValue({ mask, definitions })['~standard'].validate(shown);
			const slots = maskedInputFieldValue({ mask, definitions, unmask: true })['~standard'].validate(unmasked);
			expect('issues' in masked && masked.issues !== undefined, name).toBe(
				'issues' in slots && slots.issues !== undefined,
			);
		}
	});
});

describe('the masked-input value on the server', () => {
	const engine = createFormEngine({ elements: [{ ...MaskedInputElementContract, render: () => null }] });
	const config = engine.validateForm({
		id: 'pay',
		steps: [{ id: 'main', title: 'Main', elements: [field({ name: 'card', mask: '0000 0000' })] }],
	});
	const validate = (values: Record<string, unknown>) =>
		engine.submissionSchema(config)['~standard'].validate(values) as StandardSchemaV1.Result<unknown>;

	test('submissionSchema refuses a value that does not fill the mask, at its field', () => {
		expect(validate({ card: '1234 56' }).issues).toMatchObject([
			{ path: ['card'], message: expect.stringContaining('0000 0000') },
		]);
		expect(validate({ card: '1234 567x' }).issues).toMatchObject([{ path: ['card'] }]);
	});

	test('submissionSchema accepts a complete value, and an optional field left empty', () => {
		expect(validate({ card: '1234 5678' })).toEqual({ value: { card: '1234 5678' } });
		expect(validate({ card: '' }).issues).toBeUndefined();
	});
});

describe('a definition is a Unicode-mode regular expression, as the built-in slots', () => {
	const upper = { mask: 'A-00', definitions: { A: '\\p{Lu}' } };

	test('a Unicode property escape matches the characters it names', () => {
		expect(fitsMask('Ä-12', upper)).toBe(true);
		expect(fitsMask('Ä12', { ...upper, unmask: true })).toBe(true);
		for (const value of ['a-12', '1-12', '--12', 'p-12']) expect(fitsMask(value, upper), value).toBe(false);
	});

	test('a source that is no regular expression in Unicode mode is refused when the form is validated', () => {
		const engine = createFormEngine({ elements: [{ ...MaskedInputElementContract, render: () => null }] });
		const result = engine.safeValidateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [field({ mask: 'X0', definitions: { X: '\\-' } })] }],
		});
		expect(result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }))).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'definitions', 'X'],
				code: 'forms/mask-definition',
				params: { key: 'X', reason: 'not-regex' },
			},
		]);
	});

	test('a strict submit takes a value the definition matches and refuses one it does not', async () => {
		const engine = createFormEngine({ elements: [{ ...MaskedInputElementContract, render: () => null }] });
		const config = engine.validateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [field(upper)] }],
		});
		const submit = (m: string) =>
			createFormStateContainer({ config, registry: engine.validations }).submit({ strict: true, values: { m } });
		expect(await submit('Ä-12')).toMatchObject({ outcome: 'passed' });
		expect(await submit('a-12')).toMatchObject({ outcome: 'invalid' });
	});
});
