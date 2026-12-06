import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { validateFormValues, type ValidationElement } from '@/engine/value-validation';
import { createDebounceScope } from '@/lib/debounce';
import { logger } from '@/lib/logger';
import { defineInput, type AnyElementRegistration } from '@/types';
import type { ValidationRegistrationConstraint } from '@/schemas/validation/types';
import { anyValue } from '../lib/any-value';

type PostcodeRule = { $type: 'postcode'; message?: string };

/** A custom rule written the way the docs show it: `$type`, a rule schema, metadata and a handler. */
const postcode = {
	$type: 'postcode',
	schema: z.object({ $type: z.literal('postcode'), message: z.optional(z.string()) }),
	metadata: { name: 'Postcode', description: 'A UK-style postcode.' },
	category: 'string',
	handler: (rule: PostcodeRule) =>
		z.string().check(z.regex(/^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/, rule.message ?? 'Invalid postcode')),
} as const;

function declaring($type: string, validation: { $type: string; handler: () => z.ZodMiniType }): AnyElementRegistration {
	return defineInput({
		value: anyValue,
		$type,
		schema: z.object({ $type: z.literal($type), name: z.string() }),
		metadata: { name: $type, category: 'input' },
		render: () => null,
		validations: [
			{
				...validation,
				schema: z.looseObject({ $type: z.literal(validation.$type) }),
				metadata: { name: validation.$type },
				category: 'generic',
			},
		],
	});
}

function schemaFor(engine: ReturnType<typeof createFormEngine>, rule: { $type: string }) {
	return engine.validations.createSchema(rule, {
		values: {},
		fieldPath: '',
		resolve: () => undefined,
		debounceScope: createDebounceScope(),
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('engine validation registry', () => {
	test('stores the rules in a read-only registry with no register or clear', () => {
		const registry = createFormEngine({ validations: [postcode] }).validations;

		expect(registry.kind).toBe('Validation');
		expect(registry.has('postcode')).toBe(true);
		expect(registry.has('required')).toBe(true);
		expect(registry.get('postcode')?.$type).toBe('postcode');
		for (const method of ['register', 'registerMultiple', 'unregister', 'clear']) {
			expect(registry).not.toHaveProperty(method);
		}
	});

	test('uses the later validation of a type and logs nothing', () => {
		const spies = (['info', 'warn', 'error'] as const).map((level) => vi.spyOn(logger, level));
		const first = declaring('first-input', { $type: 'shared-rule', handler: () => z.string() });
		const second = declaring('second-input', { $type: 'shared-rule', handler: () => z.number() });

		const engine = createFormEngine({ elements: [first, second] });

		expect(schemaFor(engine, { $type: 'shared-rule' })?.safeParse(42).success).toBe(true);
		expect(schemaFor(engine, { $type: 'shared-rule' })?.safeParse('text').success).toBe(false);
		const logged = spies.flatMap((spy) => spy.mock.calls.map((call) => JSON.stringify(call)));
		expect(logged.filter((entry) => entry.includes('shared-rule') || entry.includes('already registered'))).toEqual(
			[],
		);
	});

	test('reports the message of a custom rule passed to the engine', async () => {
		const engine = createFormEngine({ validations: [postcode] });
		const elements = [
			{ $type: 'input', name: 'postcode', rules: [{ $type: 'postcode', message: 'Enter a postcode' }] },
		];

		const invalid = await validateFormValues({
			steps: [{ elements }],
			values: { postcode: 'nope' },
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		});
		const valid = await validateFormValues({
			steps: [{ elements }],
			values: { postcode: 'SW1A 1AA' },
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		});

		expect(invalid.issues).toEqual({
			postcode: [{ type: 'postcode', message: 'Enter a postcode', severity: 'error' }],
		});
		expect(valid.issues).toEqual({});
	});

	test('lets an engine validation override one an element declares', () => {
		const element = declaring('input-a', { $type: 'postcode', handler: () => z.number() });
		const engine = createFormEngine({ elements: [element], validations: [postcode] });

		expect(schemaFor(engine, { $type: 'postcode' })?.safeParse('SW1A 1AA').success).toBe(true);
	});

	test('keeps the same winning element validation when the engine is extended with no options', () => {
		const a1 = declaring('input-a', { $type: 'x', handler: () => z.number() });
		const b = declaring('input-b', { $type: 'x', handler: () => z.string() });
		const a2 = declaring('input-a', { $type: 'x', handler: () => z.boolean() });

		const built = createFormEngine({ elements: [a1, b, a2] });
		const extended = built.extend();

		const accepts = (engine: typeof built) =>
			[true, 'text', 42].map((value) => schemaFor(engine, { $type: 'x' })?.safeParse(value).success);
		expect(accepts(extended)).toEqual(accepts(built));
		expect(accepts(extended)).toEqual([false, true, false]);
	});

	test('freezes the default rules a field type receives', () => {
		const phone = declaring('phone-input', { $type: 'phone', handler: () => z.string() });
		const registry = createFormEngine({
			elements: [phone],
			validations: [{ ...postcode, $type: 'phone', defaultFor: ['phone-input'] }],
		}).validations;

		const rules = registry.getDefaultRulesForFieldType('phone-input');
		expect(rules).toEqual([{ $type: 'phone' }]);
		expect(Object.isFrozen(rules)).toBe(true);
		expect(Object.isFrozen(rules[0])).toBe(true);
		expect(registry.getDefaultRulesForFieldType('no-such-type')).toEqual([]);
	});

	test('does not see validations added to the list after the engine is built', () => {
		const list: ValidationRegistrationConstraint[] = [postcode];
		const engine = createFormEngine({ validations: list });
		list.push({ ...postcode, $type: 'late-rule' });

		expect(engine.extend().validations.has('late-rule')).toBe(false);
	});

	test('keeps engine validations when the engine is extended', () => {
		const engine = createFormEngine({ validations: [postcode] }).extend({
			elements: [declaring('extra-input', { $type: 'extra-rule', handler: () => z.string() })],
		});

		expect(engine.validations.has('postcode')).toBe(true);
		expect(engine.validations.has('extra-rule')).toBe(true);
	});

	test('adds validations given to extend', () => {
		const engine = createFormEngine().extend({ validations: [postcode] });

		expect(engine.validations.has('postcode')).toBe(true);
	});

	test('rejects a validation whose schema is not a Standard Schema', () => {
		expect(() =>
			createFormEngine({
				validations: [{ ...postcode, schema: {} } as unknown as typeof postcode],
			}),
		).toThrow("Validation 'postcode' schema must implement Standard Schema");
	});
});

const validateWith = (elements: ValidationElement[], values: Record<string, unknown>) =>
	validateFormValues({
		steps: [{ elements }],
		values,
		registry: createFormEngine().validations,
		debounceScope: createDebounceScope(),
	});

const lengthField = (name: string, $type: 'minLength' | 'maxLength', value: number, trim?: boolean) => [
	{ $type: 'input', name, rules: [{ $type, value, trim }] },
];

describe('whitespace-only text', () => {
	test('is empty for the required rule', async () => {
		const blank = await validateWith([{ $type: 'input', name: 'name', rules: [{ $type: 'required' }] }], {
			name: '   ',
		});
		const padded = await validateWith([{ $type: 'input', name: 'name', rules: [{ $type: 'required' }] }], {
			name: ' Ada ',
		});

		expect(blank.issues.name?.map((issue) => issue.type)).toEqual(['required']);
		expect(padded.issues).toEqual({});
	});

	test('minLength counts trimmed text when it asks to', async () => {
		const tenSpaces = { bio: ' '.repeat(10) };

		const trimmed = await validateWith(lengthField('bio', 'minLength', 10, true), tenSpaces);
		const untrimmed = await validateWith(lengthField('bio', 'minLength', 10), tenSpaces);
		const atLimit = await validateWith(lengthField('bio', 'minLength', 5, true), { bio: '  abcde  ' });

		expect(trimmed.issues.bio?.map((issue) => issue.type)).toEqual(['minLength']);
		expect(untrimmed.issues).toEqual({});
		expect(atLimit.issues).toEqual({});
	});

	test('reports required alone on a required field', async () => {
		const result = await validateWith(
			[
				{
					$type: 'input',
					name: 'bio',
					rules: [{ $type: 'minLength', value: 10, trim: true }, { $type: 'required' }],
				},
			],
			{ bio: '   ' },
		);

		expect(result.issues.bio?.map((issue) => issue.type)).toEqual(['required']);
	});

	test('reports required alone on a field a constraint requires, and email while it does not', async () => {
		const elements: ValidationElement[] = [
			{ $type: 'input', name: 'accountType' },
			{
				$type: 'input',
				name: 'email',
				rules: [{ $type: 'email' }],
				constraints: [{ field: 'accountType', operator: 'equals', value: 'business', $type: 'require' }],
			},
		];

		const business = await validateWith(elements, { accountType: 'business', email: '   ' });
		const personal = await validateWith(elements, { accountType: 'personal', email: '   ' });

		expect(business.issues.email?.map((issue) => issue.type)).toEqual(['required']);
		expect(personal.issues.email?.map((issue) => issue.type)).toEqual(['email']);
	});
});

const text = (...codes: number[]) => String.fromCodePoint(...codes);

describe('text of only whitespace and invisible characters', () => {
	const [zwsp, zwj, bom, wordJoiner, vs16] = [0x200b, 0x200d, 0xfeff, 0x2060, 0xfe0f].map((code) => text(code));
	const family = text(0x1f468, 0x200d, 0x1f469);
	const heart = text(0x2764, 0xfe0f);
	/** A subdivision flag: the black flag followed by the tags of `gbsct` and the cancel tag. */
	const scotland = text(0x1f3f4, 0xe0067, 0xe0062, 0xe0073, 0xe0063, 0xe0074, 0xe007f);
	const requiredName = [{ $type: 'input', name: 'name', rules: [{ $type: 'required' }, { $type: 'email' }] }];

	/**
	 * Zero-width space, non-joiner and joiner, byte order mark, word joiner, soft hyphen, Hangul filler, Mongolian
	 * vowel separator, next line, left-to-right mark, right-to-left override, a variation selector alone, a language
	 * tag and a musical symbol format control (both outside the BMP).
	 */
	test.each(
		[
			0x200b, 0x200c, 0x200d, 0xfeff, 0x2060, 0xad, 0x3164, 0x180e, 0x85, 0x200e, 0x202e, 0xfe0f, 0xe0001,
			0x1d173,
		].map((code) => [code.toString(16).toUpperCase().padStart(4, '0'), code] as const),
	)('is empty for the required rule: U+%s', async (_, code) => {
		const char = text(code);

		const alone = await validateWith(requiredName, { name: char });
		const mixed = await validateWith(requiredName, { name: ` ${char}\t${char} ` });

		expect(alone.issues.name?.map((issue) => issue.type)).toEqual(['required']);
		expect(mixed.issues.name?.map((issue) => issue.type)).toEqual(['required']);
	});

	test('is content for the required rule when it is a format character that shows a mark', async () => {
		const required = [{ $type: 'input', name: 'name', rules: [{ $type: 'required' }] }];

		const arabicNumberSign = await validateWith(required, { name: text(0x600) });

		expect(arabicNumberSign.issues).toEqual({});
	});

	test('a trimming length rule counts the text without invisible characters at either end', async () => {
		const value = { bio: `${zwsp}${bom} abc${wordJoiner} ${zwj}` };

		const tooShort = await validateWith(lengthField('bio', 'minLength', 4, true), value);
		const fits = await validateWith(lengthField('bio', 'maxLength', 3, true), value);
		const untrimmed = await validateWith(lengthField('bio', 'maxLength', 3), value);

		expect(tooShort.issues.bio?.map((issue) => issue.type)).toEqual(['minLength']);
		expect(fits.issues).toEqual({});
		expect(untrimmed.issues.bio?.map((issue) => issue.type)).toEqual(['maxLength']);
	});

	test.each([
		['a joiner inside an emoji sequence and the variation selector that ends it', `${family}${heart}`],
		['the tags that end a subdivision flag', `${family}${scotland}`],
	])('a trimming length rule keeps %s', async (_, content) => {
		const value = { bio: `${zwj} ${content} ${zwsp}` };

		const atMin = await validateWith(lengthField('bio', 'minLength', content.length, true), value);
		const atMax = await validateWith(lengthField('bio', 'maxLength', content.length, true), value);

		expect(atMin.issues).toEqual({});
		expect(atMax.issues).toEqual({});
	});

	test('a trimming length rule drops a variation selector that follows only invisible characters', async () => {
		const result = await validateWith(lengthField('bio', 'maxLength', 2, true), { bio: `ab ${vs16}` });

		expect(result.issues).toEqual({});
	});
});

describe('the trim option of maxLength', () => {
	test('counts the trimmed text only when the rule trims', async () => {
		const padded = { code: '  abc  ' };

		const trimmed = await validateWith(lengthField('code', 'maxLength', 3, true), padded);
		const untrimmed = await validateWith(lengthField('code', 'maxLength', 3), padded);

		expect(trimmed.issues).toEqual({});
		expect(untrimmed.issues.code?.map((issue) => issue.type)).toEqual(['maxLength']);
	});
});
