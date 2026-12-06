import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { ArrayElementContract, FieldSetContract, InputElementContract } from '@/default-elements';

const engine = createFormEngine({
	elements: [InputElementContract, FieldSetContract, ArrayElementContract].map((contract) => ({
		...contract,
		render: () => null,
	})),
});

const issuesOf = (steps: unknown[]) => {
	const result = engine.safeValidateForm({ id: 'f', steps });
	return result.success ? [] : result.issues;
};

const step = (id: string, elements: unknown[]) => ({ id, title: id, elements });
const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });

describe('ids a form config holds', () => {
	test('refuses a duplicate element id at the second element, in another step, inside a group or in a row', () => {
		expect(issuesOf([step('s', [input('x', { id: 'a' }), input('y', { id: 'a' })])])).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'id'],
				message: expect.stringContaining("Element id 'a' is a duplicate"),
				code: 'forms/duplicate-element-id',
				params: { id: 'a' },
			},
		]);
		expect(
			issuesOf([
				step('s', [input('x', { id: 'a' })]),
				step('t', [{ $type: 'fieldSet', name: 'g', elements: [input('y', { id: 'a' })] }]),
			]),
		).toEqual([
			{
				path: ['steps', 1, 'elements', 0, 'elements', 0, 'id'],
				message: expect.any(String),
				code: 'forms/duplicate-element-id',
				params: { id: 'a' },
			},
		]);
		expect(
			issuesOf([
				step('s', [
					input('email', { id: 'email' }),
					{ $type: 'arrayElements', name: 'contacts', elements: [input('email', { id: 'email' })] },
				]),
			]),
		).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'elements', 0, 'id'],
				message: expect.any(String),
				code: 'forms/duplicate-element-id',
				params: { id: 'email' },
			},
		]);
	});

	test('lets a step and an element share an id, and elements without one pass', () => {
		expect(issuesOf([step('a', [input('x', { id: 'a' }), input('y'), input('z')])])).toEqual([]);
	});

	test('refuses a duplicate rule id on one element at the second rule, and lets two elements reuse one', () => {
		const rules = [
			{ $type: 'required', id: 'r' },
			{ $type: 'minLength', value: 2, id: 'r' },
		];
		expect(issuesOf([step('s', [input('x', { rules })])])).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'rules', 1, 'id'],
				message: expect.stringContaining("Rule id 'r' is a duplicate"),
				code: 'forms/duplicate-rule-id',
				params: { id: 'r' },
			},
		]);
		const blank = [
			{ $type: 'required', id: '' },
			{ $type: 'minLength', value: 2, id: '' },
		];
		expect(issuesOf([step('s', [input('x', { rules: blank })])])).toEqual([]);
		const one = [{ $type: 'required', id: 'r' }];
		expect(issuesOf([step('s', [input('x', { rules: one }), input('y', { rules: one })])])).toEqual([]);
	});
});
