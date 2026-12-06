import { safeParseStandardSchema } from '@schema-engine/registry';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import * as defaultElements from '@/default-elements';
import {
	CheckboxGroupElementContract,
	ChoiceOptionSchema,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
	choiceOptions,
} from '@/default-elements';

const engine = createFormEngine({
	elements: [SelectElementContract, RadioElementContract, CheckboxGroupElementContract, ComboboxElementContract].map(
		(contract) => ({ ...contract, render: () => null }),
	),
});

const issuesOf = ($type: string, options: unknown[]) => {
	const result = engine.safeValidateForm({
		id: 'f',
		steps: [{ id: 's', title: 'S', elements: [{ $type, name: 'choice', options }] }],
	});
	return result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }));
};

const at = (...path: PropertyKey[]) => ['steps', 0, 'elements', 0, 'options', ...path];

describe.each(['select', 'radio', 'checkbox-group', 'combobox'])('the options of %s', ($type) => {
	test('take distinct, non-empty values', () => {
		expect(
			issuesOf($type, [
				{ value: 'a', label: 'A' },
				{ value: 1, label: 'One' },
				{ value: ' ', label: 'Space' },
				{ value: 0, label: 'Zero' },
			]),
		).toEqual([]);
	});

	test("refuse an empty value as 'forms/empty-option-value'", () => {
		expect(
			issuesOf($type, [
				{ value: 'a', label: 'A' },
				{ value: '', label: 'None' },
			]),
		).toEqual([{ path: at(1, 'value'), code: 'forms/empty-option-value', params: {} }]);
	});

	test("refuse a value an earlier option has, compared as text, as 'forms/duplicate-option-value' at the repeat", () => {
		expect(
			issuesOf($type, [
				{ value: 1, label: 'One' },
				{ value: 'b', label: 'B' },
				{ value: '1', label: 'Also one' },
				{ value: 'b', label: 'B again' },
			]),
		).toEqual([
			{ path: at(2, 'value'), code: 'forms/duplicate-option-value', params: { value: '1' } },
			{ path: at(3, 'value'), code: 'forms/duplicate-option-value', params: { value: 'b' } },
		]);
	});
});

describe('the shared option schema', () => {
	test('refuses an empty value on its own, and lets a custom choice element pick its keys', () => {
		expect(safeParseStandardSchema(ChoiceOptionSchema, { value: '', label: 'None' }).success).toBe(false);
		expect(safeParseStandardSchema(z.pick(ChoiceOptionSchema, { value: true }), { value: '' }).success).toBe(false);
	});

	test('says in its JSON Schema that a text value is not empty', () => {
		expect(z.toJSONSchema(ChoiceOptionSchema)).toMatchObject({
			properties: { value: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'number' }] } },
		});
	});
});

describe('choiceOptions with a custom option schema', () => {
	const ImageOptionsSchema = choiceOptions(z.extend(ChoiceOptionSchema, { image: z.string() }));

	/** The forms issue code rides in `params.code` until `fromSchemaIssues` lifts it. */
	const issuesOf = (options: unknown) => {
		const result = z.safeParse(ImageOptionsSchema, options);
		return result.success
			? []
			: result.error.issues.map((issue) => ({
					path: issue.path,
					params: issue.code === 'custom' ? issue.params : undefined,
				}));
	};

	test('is exported from the default-elements entry', () => {
		expect(defaultElements.choiceOptions).toBeTypeOf('function');
	});

	test('takes only an option whose value is text or a number', () => {
		// @ts-expect-error a boolean value is not an option value
		choiceOptions(z.strictObject({ value: z.boolean() }));
	});

	test('accepts the key the option adds', () => {
		expect(
			z.safeParse(ImageOptionsSchema, [
				{ value: 'a', label: 'A', image: 'a.png' },
				{ value: 1, label: 'One', image: 'one.png' },
			]),
		).toMatchObject({ success: true, data: [{ image: 'a.png' }, { image: 'one.png' }] });
	});

	test("refuses a value an earlier option has, compared as text, as 'forms/duplicate-option-value' at the repeat", () => {
		expect(
			issuesOf([
				{ value: 1, label: 'One', image: 'one.png' },
				{ value: '1', label: 'Also one', image: 'also-one.png' },
			]),
		).toEqual([{ path: [1, 'value'], params: { code: 'forms/duplicate-option-value', value: '1' } }]);
	});

	test("refuses an empty value as 'forms/empty-option-value'", () => {
		expect(issuesOf([{ value: '', label: 'None', image: 'none.png' }])).toEqual([
			{ path: [0, 'value'], params: { code: 'forms/empty-option-value' } },
		]);
	});

	test('refuses a key the extended option does not declare', () => {
		expect(
			z.safeParse(ImageOptionsSchema, [{ value: 'a', label: 'A', image: 'a.png', icon: 'x' }]).error?.issues,
		).toMatchObject([{ code: 'unrecognized_keys', keys: ['icon'], path: [0] }]);
	});
});
