import { safeParseStandardSchema } from '@schema-engine/registry';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createDefaultValidationRegistry } from '../../src/schemas/validation/validation-registry';
import * as defaultElementsEntry from '../../src/default-elements';
import {
	completeCodeRule,
	defaultElementContracts,
	inputOTPFieldValue,
	maskedInputFieldValue,
	NumberElementContract,
	numberFieldValue,
	optionList,
	optionValue,
	SliderElementContract,
	sliderFieldValue,
} from '../../src/default-elements';

const acceptsConfig = ($type: string, config: Record<string, unknown>): boolean => {
	const contract = defaultElementContracts.get($type);
	if (!contract) throw new Error(`no contract for ${$type}`);
	const schema: StandardSchemaV1 = contract.schema;
	return safeParseStandardSchema(schema, { $type, name: 'field', ...config }).success;
};

const acceptsValue = (value: StandardSchemaV1, n: number) => safeParseStandardSchema(value, n).success;

describe('the element contracts', () => {
	test('name each element once, with the kind the engine reads', () => {
		expect(defaultElementContracts.size).toBe(18);
		expect(defaultElementContracts.get('submit')?.kind).toBe('static');
		expect(defaultElementContracts.get('arrayElements')).toMatchObject({ kind: 'input', containerKind: 'array' });
		expect(defaultElementContracts.get('input')?.kind).toBe('input');
	});

	test('hold no part of a renderer', () => {
		for (const contract of defaultElementContracts.all()) {
			expect(contract, contract.$type).not.toHaveProperty('render');
			expect(contract, contract.$type).not.toHaveProperty('validations');
		}
	});

	test('declare childPaths on exactly the containers, and no other element', () => {
		const withChildPaths = defaultElementContracts
			.all()
			.filter((contract) => 'childPaths' in contract)
			.map((contract) => contract.$type);

		expect(withChildPaths.toSorted()).toEqual(['arrayElements', 'fieldSet']);
		expect(defaultElementContracts.get('fieldSet')?.childPaths).toEqual([{ keys: ['elements'], list: true }]);
		expect(defaultElementContracts.get('arrayElements')?.childPaths).toEqual([{ keys: ['elements'], list: true }]);
	});

	test('declare the value an input writes, and none for a container or a static element', () => {
		const withoutValue = defaultElementContracts
			.all()
			.filter((contract) => !('value' in contract))
			.map((contract) => contract.$type);

		expect(withoutValue.toSorted()).toEqual(['arrayElements', 'fieldSet', 'submission-alert', 'submit']);
	});

	test('take the value of a masked input as text that fills its mask: the display, or with unmask the slots', () => {
		const masked = maskedInputFieldValue({ mask: '00-00' });
		const unmasked = maskedInputFieldValue({ mask: '00-00', unmask: true });

		expect(safeParseStandardSchema(masked, '12-34').success).toBe(true);
		expect(safeParseStandardSchema(unmasked, '1234').success).toBe(true);
		for (const value of [5, '12-3', '12-', '1234', '12-3x', '12-345']) {
			expect(safeParseStandardSchema(masked, value).success, String(value)).toBe(false);
		}
		for (const value of ['123', '12-34', '12345', '12a4']) {
			expect(safeParseStandardSchema(unmasked, value).success, value).toBe(false);
		}
	});

	test('read a masked input slot as its definition, an escaped slot character as a separator, and an astral character as one', () => {
		const value = maskedInputFieldValue({ mask: 'XX\\0-**', definitions: { X: '[A-F]' } });

		expect(safeParseStandardSchema(value, 'AF0-😀b').success).toBe(true);
		expect(safeParseStandardSchema(value, 'AG0-ab').success).toBe(false);
		expect(safeParseStandardSchema(value, 'AF1-ab').success).toBe(false);
	});

	test('refuse an incomplete masked value with the mask in its params, for the formatter', () => {
		const result = maskedInputFieldValue({ mask: '00/00' })['~standard'].validate('12/');

		expect(result).toMatchObject({
			issues: [{ message: expect.stringContaining('00/00'), params: { mask: '00/00' } }],
		});
	});

	test('hold a slider value to the bounds of its configuration', () => {
		const value = sliderFieldValue({ min: 0, max: 10, step: 1 });

		expect(safeParseStandardSchema(value, 10).success).toBe(true);
		expect(safeParseStandardSchema(value, 11).success).toBe(false);
	});

	test('take a whole, positive count for every count field, and refuse a fraction, zero or less', () => {
		const items = { elements: [{ $type: 'input', name: 'item' }] };
		const options = { options: [{ value: 'a', label: 'A' }] };
		const cases: [string, Record<string, unknown>, string, number, number[]][] = [
			['input-otp', {}, 'length', 6, [0.5, 0, -1]],
			['arrayElements', items, 'minItems', 0, [1.5, -1]],
			['arrayElements', items, 'maxItems', 3, [2.5, 0]],
			['textarea', {}, 'rows', 4, [2.5, 0]],
			['textarea', {}, 'cols', 40, [2.5, 0]],
			['drop-zone', {}, 'maxFiles', 2, [1.5, 0, -1]],
			['drop-zone', {}, 'maxSize', 0, [1.5, -1]],
			['drop-zone', {}, 'minSize', 0, [1.5, -1]],
			['select', options, 'size', 4, [1.5, 0]],
		];

		for (const [$type, extra, key, valid, invalid] of cases) {
			expect(acceptsConfig($type, { ...extra, [key]: valid }), `${$type}.${key} = ${valid}`).toBe(true);
			for (const bad of invalid) {
				expect(acceptsConfig($type, { ...extra, [key]: bad }), `${$type}.${key} = ${bad}`).toBe(false);
			}
		}
	});

	test('take a whole count in the rules that count, and refuse a fraction or a negative', () => {
		const registry = createDefaultValidationRegistry();
		const accepts = (rule: { $type: string } & Record<string, unknown>) => registry.check(rule).ok;
		for (const $type of ['minLength', 'maxLength', 'minItems', 'maxItems']) {
			expect(accepts({ $type, value: 0 }), `${$type} 0`).toBe(true);
			expect(accepts({ $type, value: 2.5 }), `${$type} 2.5`).toBe(false);
			expect(accepts({ $type, value: -1 }), `${$type} -1`).toBe(false);
		}
		for (const $type of ['datetime', 'time']) {
			expect(accepts({ $type, precision: -1 }), `${$type} precision -1`).toBe(true);
			expect(accepts({ $type, precision: 0.5 }), `${$type} precision 0.5`).toBe(false);
			expect(accepts({ $type, precision: -2 }), `${$type} precision -2`).toBe(false);
		}
		for (const key of ['debounce', 'cacheTTL']) {
			expect(accepts({ $type: 'async', url: '/check', [key]: 0 }), `async ${key} 0`).toBe(true);
			expect(accepts({ $type: 'async', url: '/check', [key]: -1 }), `async ${key} -1`).toBe(false);
		}
	});

	test('take the autoDismiss of a submission alert in milliseconds, zero or more', () => {
		expect(acceptsConfig('submission-alert', { autoDismiss: 0 })).toBe(true);
		expect(acceptsConfig('submission-alert', { autoDismiss: 1500 })).toBe(true);
		expect(acceptsConfig('submission-alert', { autoDismiss: -1 })).toBe(false);
	});

	test('take only a positive step on a slider or a number field', () => {
		for (const $type of ['slider', 'number']) {
			expect(acceptsConfig($type, { step: 0.5 }), `${$type} 0.5`).toBe(true);
			expect(acceptsConfig($type, { step: 0 }), `${$type} 0`).toBe(false);
			expect(acceptsConfig($type, { step: -1 }), `${$type} -1`).toBe(false);
		}
	});

	test('hold a slider and a number value to their step, counted from min, else the default of a number, else 0, as HTML does', () => {
		expect(SliderElementContract.value).toBe(sliderFieldValue);
		expect(NumberElementContract.value).toBe(numberFieldValue);
		for (const valueOf of [sliderFieldValue, numberFieldValue]) {
			const even = valueOf({ min: 0, max: 100, step: 2 });
			expect(acceptsValue(even, 4)).toBe(true);
			expect(acceptsValue(even, 3)).toBe(false);

			const odd = valueOf({ min: 1, max: 100, step: 2 });
			expect(acceptsValue(odd, 3)).toBe(true);
			expect(acceptsValue(odd, 4)).toBe(false);

			const tenths = valueOf({ min: 0, max: 1, step: 0.1 });
			for (const n of [0.3, 0.7, 0.1 + 0.2, 1]) expect(acceptsValue(tenths, n), `${n} on 0.1`).toBe(true);
			expect(acceptsValue(tenths, 0.35)).toBe(false);
			expect(acceptsValue(tenths, 0.3 + 1e-9)).toBe(false);

			const cents = valueOf({ min: 0.01, max: 1e7, step: 0.01 });
			expect(acceptsValue(cents, 123456.78)).toBe(true);
			expect(acceptsValue(cents, 123456.785)).toBe(false);
			expect(acceptsValue(cents, 123456.78 + 1e-6)).toBe(false);
		}

		const units = numberFieldValue({ step: 1 });
		expect(acceptsValue(units, 1e12)).toBe(true);
		expect(acceptsValue(units, 1e12 + 0.001)).toBe(false);

		const noMin = numberFieldValue({ step: 0.5 });
		expect(acceptsValue(noMin, -1.5)).toBe(true);
		expect(acceptsValue(noMin, 1.25)).toBe(false);

		const fromDefault = numberFieldValue({ step: 1, defaultValue: 1.5 });
		expect(acceptsValue(fromDefault, 2.5)).toBe(true);
		expect(acceptsValue(fromDefault, 2)).toBe(false);
		expect(acceptsValue(numberFieldValue({ min: 0, step: 1, defaultValue: 1.5 }), 2)).toBe(true);
	});

	test('hold a number value to the min and max it declares, and to no step when it declares none', () => {
		const bounded = numberFieldValue({ min: 1, max: 10 });

		expect(safeParseStandardSchema(bounded, 0).success).toBe(false);
		expect(safeParseStandardSchema(bounded, 11).success).toBe(false);
		expect(safeParseStandardSchema(bounded, 1.5).success).toBe(true);
		expect(safeParseStandardSchema(numberFieldValue({}), -1e9 + 0.123).success).toBe(true);
	});

	test('hold an OTP value to at most its length', () => {
		const value = inputOTPFieldValue({ length: 4 });

		expect(safeParseStandardSchema(value, '12').success).toBe(true);
		expect(safeParseStandardSchema(value, '1234').success).toBe(true);
		expect(safeParseStandardSchema(value, '12345').success).toBe(false);
	});

	test('hold an OTP value to its allowedCharacters, digits when absent', () => {
		const numeric = inputOTPFieldValue({ length: 6 });
		const alphanumeric = inputOTPFieldValue({ length: 6, allowedCharacters: 'alphanumeric' });

		expect(safeParseStandardSchema(numeric, '0123').success).toBe(true);
		expect(safeParseStandardSchema(numeric, 'abcdef').success).toBe(false);
		expect(safeParseStandardSchema(numeric, '12 34').success).toBe(false);
		expect(safeParseStandardSchema(alphanumeric, 'aB3dE9').success).toBe(true);
		expect(safeParseStandardSchema(alphanumeric, '!@#$%^').success).toBe(false);
		expect(safeParseStandardSchema(alphanumeric, 'é').success).toBe(false);
	});

	test('derive the complete-code rule of an OTP with a stable id and the length as its value, and no text of its own', () => {
		expect(completeCodeRule({ length: 4 }).rule).toEqual({ $type: 'minLength', id: 'complete-code', value: 4 });
		expect(completeCodeRule({ incompleteMessage: 'Finish the code' }).rule).toEqual({
			$type: 'minLength',
			id: 'complete-code',
			value: 6,
			message: 'Finish the code',
		});
		const { heldBy } = completeCodeRule({ length: 4 });
		expect(heldBy({ $type: 'minLength', value: 4 })).toBe(true);
		expect(heldBy({ $type: 'minLength', value: 3 })).toBe(false);
	});
});

describe('the option value helpers of the default-elements entry', () => {
	const options = [{ value: 1 }, { value: 'b' }, { value: 'c', disabled: true }];
	const accepts = (schema: StandardSchemaV1, value: unknown) => safeParseStandardSchema(schema, value).success;

	test('optionValue takes the value as the option declares it, so a text key is not a number option', () => {
		expect(accepts(optionValue(options), 1)).toBe(true);
		expect(accepts(optionValue(options), '1')).toBe(false);
	});

	test('optionList takes a list of those values', () => {
		expect(accepts(optionList(options), [1, 'b'])).toBe(true);
		expect(accepts(optionList(options), ['1'])).toBe(false);
	});

	test('an unknown list of options checks only the type of the value, so no option is refused for being absent', () => {
		expect(accepts(optionValue(undefined), 'anything')).toBe(true);
		expect(accepts(optionValue(undefined), 7)).toBe(true);
		expect(accepts(optionValue(undefined), true)).toBe(false);
		expect(accepts(optionValue(undefined), ['a'])).toBe(false);
		expect(accepts(optionValue([]), 'anything')).toBe(false);
	});

	test('an unknown list of options still wants a list of unique values for several choices', () => {
		expect(accepts(optionList(undefined), ['a', 1])).toBe(true);
		expect(accepts(optionList(undefined), [])).toBe(true);
		expect(accepts(optionList(undefined), ['a', 'a'])).toBe(false);
		expect(accepts(optionList(undefined), [true])).toBe(false);
		expect(accepts(optionList(undefined), 'a')).toBe(false);
		expect(accepts(optionList([]), ['a'])).toBe(false);
	});

	test('an unknown list writes the type of the value in the JSON Schema and no enum', () => {
		expect(z.toJSONSchema(optionValue(undefined) as z.ZodMiniType)).toMatchObject({ type: ['string', 'number'] });
		expect(z.toJSONSchema(optionValue(undefined) as z.ZodMiniType)).not.toHaveProperty('enum');
		expect(z.toJSONSchema(optionList(undefined) as z.ZodMiniType)).toMatchObject({
			type: 'array',
			uniqueItems: true,
			items: { type: ['string', 'number'] },
		});
	});
});

describe('the options of a choice element', () => {
	const choiceTypes = ['radio', 'checkbox-group', 'select', 'combobox'];

	test.each(choiceTypes)('%s keeps a text description of an option and refuses any other', ($type) => {
		const contract = defaultElementContracts.get($type);
		if (!contract) throw new Error(`no contract for ${$type}`);
		const schema: StandardSchemaV1 = contract.schema;
		const options = [
			{ value: 'basic', label: 'Basic', description: 'Up to 5 users' },
			{ value: 'pro', label: 'Pro' },
		];
		const result = safeParseStandardSchema(schema, { $type, name: 'plan', options });

		expect(result).toMatchObject({ success: true, data: { options } });
		expect(acceptsConfig($type, { options: [{ value: 1, label: 'One', description: 2 }] })).toBe(false);
	});
});

describe('the config schema of every default element', () => {
	const configSchemas = Object.entries<unknown>(defaultElementsEntry).filter(
		(entry): entry is [string, z.ZodMiniObject] =>
			entry[1] instanceof z.ZodMiniObject && '$type' in entry[1].shape && 'name' in entry[1].shape,
	);

	test('is exported for each default element', () => {
		expect(configSchemas).toHaveLength(defaultElementContracts.size);
	});

	test.each(configSchemas)(
		'%s takes z.extend with a new $type and a key of its own, and stays strict',
		(_, schema) => {
			const extended = z.extend(schema, { $type: z.literal('custom'), brand: z.optional(z.string()) });

			expect(extended.safeParse({ $type: 'custom', brand: 'x', other: 1 }).error?.issues).toContainEqual(
				expect.objectContaining({ code: 'unrecognized_keys', keys: ['other'] }),
			);
		},
	);
});
