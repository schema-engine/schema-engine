import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { FieldSetContract, InputElementContract } from '@/default-elements';

const engine = createFormEngine({
	elements: [InputElementContract, FieldSetContract].map((contract) => ({ ...contract, render: () => null })),
});

const issuesOf = (steps: unknown[]) => {
	const result = engine.safeValidateForm({ id: 'f', steps });
	return result.success ? [] : result.issues;
};

const step = (id: string, elements: unknown[]) => ({ id, title: id, elements });
const input = (name: string, extra: Record<string, unknown> = {}) => ({ $type: 'input', name, ...extra });

describe('ids a form config holds', () => {
	test('refuses a duplicate step id at the second step', () => {
		expect(issuesOf([step('a', [input('x')]), step('a', [input('y')])])).toEqual([
			{ path: ['steps', 1, 'id'], message: expect.stringContaining("Step id 'a' is a duplicate") },
		]);
	});

	test('refuses a duplicate element id at the second element, in another step or inside a group', () => {
		expect(issuesOf([step('s', [input('x', { id: 'a' }), input('y', { id: 'a' })])])).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'id'],
				message: expect.stringContaining("Element id 'a' is a duplicate"),
			},
		]);
		expect(
			issuesOf([
				step('s', [input('x', { id: 'a' })]),
				step('t', [{ $type: 'fieldSet', name: 'g', elements: [input('y', { id: 'a' })] }]),
			]),
		).toEqual([{ path: ['steps', 1, 'elements', 0, 'elements', 0, 'id'], message: expect.any(String) }]);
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
			},
		]);
		const one = [{ $type: 'required', id: 'r' }];
		expect(issuesOf([step('s', [input('x', { rules: one }), input('y', { rules: one })])])).toEqual([]);
	});
});
