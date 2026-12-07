import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { createFormEngine } from '@/engine/create-form-engine';
import { createDebounceScope } from '@/lib/debounce';
import { validateFormValues } from '@/engine/value-validation';
import { createDefaultValidationRegistry } from '@/schemas/validation/validation-registry';
import {
	ArrayElementContract,
	DropZoneElementContract,
	InputElementContract,
	InputOTPElementContract,
	NumberElementContract,
	SliderElementContract,
} from '@/default-elements';

afterEach(() => {
	vi.restoreAllMocks();
});

const engine = createFormEngine({
	elements: [
		NumberElementContract,
		SliderElementContract,
		InputOTPElementContract,
		InputElementContract,
		ArrayElementContract,
		DropZoneElementContract,
	].map((contract) => ({ ...contract, render: () => null })),
});

const form = (element: Record<string, unknown>) => ({
	id: 'form',
	steps: [{ id: 'main', title: 'Main', elements: [element] }],
});

/** The rules of the one element of a validated form. */
const rulesOf = (element: Record<string, unknown>) => engine.validateForm(form(element)).steps[0]?.elements[0]?.rules;

/** The issues the one field named `field` reports for `value`. */
async function issuesFor(element: Record<string, unknown>, value: unknown) {
	const config = engine.validateForm(form({ name: 'field', ...element }));
	const { issues } = await validateFormValues({
		steps: config.steps,
		values: { field: value },
		registry: createDefaultValidationRegistry(),
		debounceScope: createDebounceScope(),
	});
	return issues.field;
}

describe('rules a field derives', () => {
	test('a number derives min, max and step rules, which report to the formatter with no text of their own', async () => {
		const number = { $type: 'number', min: 0, max: 10, step: 2 };

		expect(await issuesFor(number, 3)).toEqual([{ type: 'step', params: { step: 2, base: 0 }, severity: 'error' }]);
		expect(await issuesFor(number, 12)).toEqual([{ type: 'max', params: { max: 10 }, severity: 'error' }]);
		expect(await issuesFor(number, -2)).toEqual([{ type: 'min', params: { min: 0 }, severity: 'error' }]);
		expect(await issuesFor(number, 4)).toBeUndefined();
	});

	test('an optional number left blank passes its implied and authored bounds, as HTML skips them', async () => {
		for (const blank of ['', undefined, null]) {
			expect(await issuesFor({ $type: 'number', min: 0 }, blank), String(blank)).toBeUndefined();
			expect(
				await issuesFor({ $type: 'number', rules: [{ $type: 'min', value: 5 }] }, blank),
				String(blank),
			).toBeUndefined();
		}
		expect(await issuesFor({ $type: 'number', min: 0, rules: [{ $type: 'required' }] }, '')).toMatchObject([
			{ type: 'required' },
		]);
	});

	test('the step counts from min, else from the default of a number, else from 0, and allows decimal rounding', async () => {
		expect(await issuesFor({ $type: 'number', step: 1, defaultValue: 1.5 }, 2.5)).toBeUndefined();
		expect(await issuesFor({ $type: 'number', step: 1, defaultValue: 1.5 }, 2)).toMatchObject([
			{ type: 'step', params: { step: 1, base: 1.5 } },
		]);
		expect(await issuesFor({ $type: 'number', step: 2 }, 3)).toMatchObject([
			{ type: 'step', params: { step: 2, base: 0 } },
		]);
		expect(await issuesFor({ $type: 'number', min: 1, step: 2 }, 3)).toBeUndefined();
		expect(await issuesFor({ $type: 'number', step: 0.1 }, 0.1 + 0.2)).toBeUndefined();
		expect(await issuesFor({ $type: 'number', step: 0.1 }, 0.35)).toMatchObject([{ type: 'step' }]);
	});

	test('a slider derives its default bounds and step', async () => {
		expect(await issuesFor({ $type: 'slider' }, 101)).toMatchObject([{ type: 'max', params: { max: 100 } }]);
		expect(await issuesFor({ $type: 'slider' }, 0.5)).toMatchObject([{ type: 'step', params: { step: 1 } }]);
		expect(await issuesFor({ $type: 'slider' }, 40)).toBeUndefined();
	});

	test('an authored blocking rule as tight as the attribute takes its place', async () => {
		const tighter = { $type: 'number', min: 0, rules: [{ $type: 'min', value: 5, message: 'Five or more' }] };

		expect(await issuesFor(tighter, 2)).toEqual([
			{ type: 'min', params: { min: 5 }, message: 'Five or more', severity: 'error' },
		]);
		const aligned = { $type: 'number', step: 1, rules: [{ $type: 'step', value: 2, message: 'Even' }] };
		expect(await issuesFor(aligned, 3)).toEqual([
			{ type: 'step', params: { step: 2, base: 0 }, message: 'Even', severity: 'error' },
		]);
	});

	test('a looser authored rule cannot relax the attribute: both apply, and validateForm warns', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const looser = { $type: 'number', min: 5, rules: [{ $type: 'min', value: 0, message: 'Not negative' }] };

		expect(await issuesFor(looser, 2)).toEqual([{ type: 'min', params: { min: 5 }, severity: 'error' }]);
		expect(warn).toHaveBeenCalledWith(
			'[schema-engine/forms]',
			"The 'min' rule of 'field' is looser than its 'min' attribute, which still holds.",
		);
	});

	test('an authored step finer than the attribute does not take its place, however close to 0 it is', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		for (const value of [0.5, 1e-16]) {
			expect(rulesOf({ $type: 'number', name: 'field', step: 1, rules: [{ $type: 'step', value }] })).toEqual([
				{ $type: 'step', value },
				{ $type: 'step', value: 1, base: 0 },
			]);
		}
	});

	test('a warning rule adds advice on top of the attribute, which still blocks', async () => {
		const advised = { $type: 'number', max: 10, rules: [{ $type: 'max', value: 8, severity: 'warning' }] };

		expect(await issuesFor(advised, 9)).toEqual([{ type: 'max', params: { max: 8 }, severity: 'warning' }]);
		expect(await issuesFor(advised, 11)).toEqual([
			{ type: 'max', params: { max: 8 }, severity: 'warning' },
			{ type: 'max', params: { max: 10 }, severity: 'error' },
		]);
	});

	test('an OTP merges its complete-code rule the same way, and an authored pattern keeps it', () => {
		expect(rulesOf({ $type: 'input-otp', name: 'field', length: 4 })).toEqual([
			{ $type: 'minLength', id: 'complete-code', value: 4 },
		]);
		expect(
			rulesOf({ $type: 'input-otp', name: 'field', length: 4, rules: [{ $type: 'minLength', value: 4 }] }),
		).toEqual([{ $type: 'minLength', value: 4 }]);
		expect(
			rulesOf({ $type: 'input-otp', name: 'field', length: 4, rules: [{ $type: 'pattern', value: '^\\d*$' }] }),
		).toEqual([
			{ $type: 'pattern', value: '^\\d*$' },
			{ $type: 'minLength', id: 'complete-code', value: 4 },
		]);
	});

	test('an OTP with a shorter authored minLength keeps its complete-code rule beside it, and warns', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		expect(
			rulesOf({ $type: 'input-otp', name: 'field', length: 4, rules: [{ $type: 'minLength', value: 2 }] }),
		).toEqual([
			{ $type: 'minLength', value: 2 },
			{ $type: 'minLength', id: 'complete-code', value: 4 },
		]);
		expect(warn).toHaveBeenCalledWith(
			'[schema-engine/forms]',
			"The 'minLength' rule of 'field' is looser than its 'length' attribute, which still holds.",
		);
	});

	test.each([
		{ $type: 'pattern', id: 'complete-code', value: '^\\d*$' },
		{ $type: 'minLength', id: 'complete-code', value: 2 },
		{ $type: 'minLength', id: 'complete-code', value: 4, severity: 'warning' },
	])('refuses an authored rule %j that takes the id of the complete-code rule it leaves in place', (rule) => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const result = engine.safeValidateForm(form({ $type: 'input-otp', name: 'field', length: 4, rules: [rule] }));

		expect(result.success ? [] : result.issues).toEqual([
			expect.objectContaining({
				path: ['steps', 0, 'elements', 0, 'rules', 0, 'id'],
				code: 'forms/duplicate-rule-id',
				params: { id: 'complete-code' },
			}),
		]);
	});

	test('accepts an authored rule with the complete-code id that takes its place, and validating it again changes nothing', () => {
		const once = engine.validateForm(
			form({
				$type: 'input-otp',
				name: 'field',
				length: 4,
				rules: [{ $type: 'minLength', id: 'complete-code', value: 4 }],
			}),
		);

		expect(once.steps[0]?.elements[0]?.rules).toEqual([{ $type: 'minLength', id: 'complete-code', value: 4 }]);
		expect(engine.validateForm(JSON.parse(JSON.stringify(once))).steps[0]?.elements[0]?.rules).toEqual(
			once.steps[0]?.elements[0]?.rules,
		);
	});

	test('an OTP refuses a code of characters it does not allow, on the server as in its widgets', async () => {
		const otp = { $type: 'input-otp', length: 6 };
		const config = engine.validateForm(form({ ...otp, name: 'field' }));

		expect(await issuesFor(otp, 'abcdef')).toMatchObject([{ type: 'valueMismatch' }]);
		expect(await issuesFor(otp, '123456')).toBeUndefined();
		expect(await issuesFor({ ...otp, allowedCharacters: 'alphanumeric' }, 'abc123')).toBeUndefined();
		expect(engine.submissionSchema(config)['~standard'].validate({ field: 'abcdef' })).toHaveProperty('issues');
	});

	test('an element derives rules only when its registration declares them, whatever keys it has', async () => {
		const tags = defineInput({
			$type: 'tags',
			schema: z.extend(BaseFieldSchema, { $type: z.literal('tags'), min: z.number(), max: z.number() }),
			metadata: { name: 'Tags', category: 'input' },
			value: () => z.array(z.string()),
			render: () => null,
		});
		const config = createFormEngine({ elements: [tags] }).validateForm(
			form({ $type: 'tags', name: 'field', min: 1, max: 3 }),
		);

		expect(config.steps[0]?.elements[0]?.rules).toBeUndefined();
	});

	test('validating a validated form derives nothing twice', () => {
		for (const element of [
			{ $type: 'input-otp', name: 'field', length: 4 },
			{ $type: 'number', name: 'field', min: 1, max: 9, step: 2 },
		]) {
			const once = engine.validateForm(form(element));

			expect(engine.validateForm(once).steps[0]?.elements[0]?.rules, element.$type).toEqual(
				once.steps[0]?.elements[0]?.rules,
			);
		}
	});
});

describe('bounds that contradict each other', () => {
	test('validateForm reports a lower bound above its upper one at the lower bound, for every element with both', () => {
		const items = { elements: [{ $type: 'input', name: 'item' }] };
		const cases: [Record<string, unknown>, string][] = [
			[{ $type: 'number', min: 5, max: 1 }, 'min'],
			[{ $type: 'slider', min: 150 }, 'min'],
			[{ $type: 'arrayElements', ...items, minItems: 3, maxItems: 2 }, 'minItems'],
			[{ $type: 'drop-zone', minSize: 10, maxSize: 5 }, 'minSize'],
		];

		for (const [element, key] of cases) {
			const result = engine.safeValidateForm(form({ name: 'field', ...element }));
			expect(result.success, String(element.$type)).toBe(false);
			if (result.success) continue;
			expect(
				result.issues.map(({ path }) => path.join('.')),
				String(element.$type),
			).toContain(`steps.0.elements.0.${key}`);
		}
		expect(engine.safeValidateForm(form({ $type: 'number', name: 'field', min: 1, max: 1 })).success).toBe(true);
	});
});
