import { describe, test, expect } from 'vitest';
import { constraintHolds, evaluateResolvedConstraints } from '../../src/constraints/constraint-evaluator';
import { resolveParticipation } from '../../src/engine/value-validation';
import type { ConstraintLogic } from '../../src/schemas';

function evaluate(input: {
	constraints?: readonly ConstraintLogic[];
	fieldValues: Record<string, unknown>;
	baseRequired?: boolean;
}) {
	return evaluateResolvedConstraints(input.constraints ?? [], input.fieldValues, input.baseRequired);
}

describe('evaluateResolvedConstraints', () => {
	describe('operator semantics', () => {
		type Operator = ConstraintLogic['operator'];

		/** Whether `operator` with `value` holds for `watched`, read through a `show` constraint. */
		function holds(operator: Operator, value: unknown, watched: unknown): boolean {
			const constraint = { field: 'source', operator, value, $type: 'show' } as ConstraintLogic;
			return evaluate({ constraints: [constraint], fieldValues: { source: watched } }).shouldShow;
		}

		test.each<[Operator, unknown, unknown, boolean]>([
			['equals', 'sports', 'sports', true],
			['equals', 'sports', 'music', false],
			['equals', 5, 5, true],
			['equals', 'sports', ['sports'], false],
			['equals', 'sports', ['sports', 'music'], false],
			['equals', ['sports', 'music'], ['music', 'sports'], true],
			['equals', ['sports'], ['sports', 'music'], false],
			['equals', ['a', 'a', 'b'], ['a', 'b', 'b'], false],
			['equals', ['a', 'b'], ['a', 'a', 'b'], false],
			['equals', [], [], true],
			['equals', 5, '5', false],
			['equals', [5], ['5'], false],
			['equals', ['sports'], 'sports', false],
			['not_equals', 'sports', ['sports'], true],
			['not_equals', ['a', 'b'], ['b', 'a'], false],
			['equals', null, null, true],
			['equals', null, undefined, false],
			['not_equals', null, null, false],
			['not_equals', null, undefined, true],
		])('%s %j against %j is %s', (operator, value, watched, expected) => {
			expect(holds(operator, value, watched)).toBe(expected);
		});

		test.each<[Operator, unknown, unknown, boolean]>([
			['in', ['sales', 'partnership'], 'sales', true],
			['in', ['sales', 'partnership'], 'support', false],
			['in', [1, 2], '1', false],
			['in', ['1'], 1, false],
			['in', [], 'sales', false],
			['in', ['sales'], ['sales'], false],
			['not_in', ['admin', 'superuser'], 'user', true],
			['not_in', ['admin', 'superuser'], 'admin', false],
			['not_in', [], 'admin', true],
			['not_in', ['sales'], ['sales'], true],
		])('%s %j against %j is %s', (operator, value, watched, expected) => {
			expect(holds(operator, value, watched)).toBe(expected);
		});

		test.each<[Operator, unknown, unknown, boolean]>([
			['contains', '@example.com', 'user@example.com', true],
			['contains', '@example.com', 'user@other.com', false],
			['contains', '', 'any text', true],
			['contains', 'test', '', false],
			['contains', 'sports', ['sports', 'music'], true],
			['contains', 'sports', ['music'], false],
			['contains', 'sport', ['sports'], false],
			['contains', 1, ['1'], false],
			['contains', '1', [1], false],
			['contains', 1, [1, 2], true],
			['contains', '2', 123, false],
			['contains', 2, '123', false],
			['contains', 'object', { name: 'object' }, false],
			['not_contains', 'spam', 'user@example.com', true],
			['not_contains', 'spam', 'spam@example.com', false],
			['not_contains', 'sports', ['sports', 'music'], false],
			['not_contains', 'sports', ['music'], true],
			['not_contains', 'object', { name: 'object' }, true],
		])('%s %j against %j is %s', (operator, value, watched, expected) => {
			expect(holds(operator, value, watched)).toBe(expected);
		});

		test.each<[Operator, unknown, unknown, boolean]>([
			['contains_any', ['sports', 'art'], ['music', 'sports'], true],
			['contains_any', ['art'], ['music', 'sports'], false],
			['contains_any', [], ['music'], false],
			['contains_any', ['music'], [], false],
			['contains_any', [1], ['1'], false],
			['contains_any', ['music'], 'music', false],
			['contains_all', ['sports', 'music'], ['music', 'art', 'sports'], true],
			['contains_all', ['sports', 'music'], ['sports'], false],
			['contains_all', [], ['music'], true],
			['contains_all', [], [], true],
			['contains_all', [1], ['1'], false],
			['contains_all', ['music'], 'music', false],
			['contains_all', [], 'music', false],
		])('%s %j against %j is %s', (operator, value, watched, expected) => {
			expect(holds(operator, value, watched)).toBe(expected);
		});

		test.each<[Operator, unknown, unknown, boolean]>([
			['greater_than', 18, 25, true],
			['greater_than', 18, 18, false],
			['greater_than', '10', '15', true],
			['greater_than', -1, '', false],
			['greater_than', -1, '  ', false],
			['greater_than', -1, [], false],
			['greater_than', 4, ['5'], false],
			['greater_than', 0, true, false],
			['less_than', 100, 50, true],
			['less_than', 100, 100, false],
			['less_than', 100, 150, false],
			['less_than', 1, '', false],
			['greater_than', null, 5, false],
			['greater_than', '', 5, false],
			['less_than', '', -1, false],
			['less_than', [], -1, false],
			['greater_than', 1, 'Infinity', false],
			['greater_than_or_equal', 4, 4, true],
			['greater_than_or_equal', 4, 4.5, true],
			['greater_than_or_equal', 4, 3.5, false],
			['greater_than_or_equal', 3.5, 3.5, true],
			['greater_than_or_equal', '4', '4', true],
			['greater_than_or_equal', 4, '3.5', false],
			['greater_than_or_equal', 0, '', false],
			['greater_than_or_equal', 0, [], false],
			['greater_than_or_equal', 0, false, false],
			['less_than_or_equal', 18, 18, true],
			['less_than_or_equal', 3, 2.5, true],
			['less_than_or_equal', 3, 3.5, false],
			['less_than_or_equal', 3.5, 3.5, true],
			['less_than_or_equal', '18', '18', true],
			['less_than_or_equal', 18, '', false],
			['less_than_or_equal', 0, '', false],
			['less_than_or_equal', 0, [], false],
		])('%s %j against %j is %s', (operator, value, watched, expected) => {
			expect(holds(operator, value, watched)).toBe(expected);
		});

		test.each<[Operator, unknown, boolean]>([
			['equals', 'x', false],
			['not_equals', 'x', true],
			['in', ['x'], false],
			['not_in', ['x'], true],
			['contains', 'x', false],
			['not_contains', 'x', true],
			['contains_any', ['x'], false],
			['contains_all', ['x'], false],
			['contains_all', [], false],
			['greater_than', -1, false],
			['less_than', 1, false],
			['greater_than_or_equal', -1, false],
			['less_than_or_equal', 1, false],
			['is_empty', undefined, true],
			['is_not_empty', undefined, false],
		])('an absent source value: %s %j is %s', (operator, value, expected) => {
			for (const watched of [undefined, null]) expect(holds(operator, value, watched)).toBe(expected);
		});

		test('each negated operator is the complement of its positive operator, for every source value', () => {
			const sources = [
				undefined,
				null,
				'',
				'sports',
				'sport',
				0,
				5,
				true,
				[],
				['sports'],
				['sports', 'music'],
				{},
			];
			const pairs: Array<[Operator, Operator, unknown]> = [
				['equals', 'not_equals', 'sports'],
				['equals', 'not_equals', ['sports']],
				['in', 'not_in', ['sports', 5]],
				['contains', 'not_contains', 'sports'],
				['is_empty', 'is_not_empty', undefined],
			];
			for (const [positive, negative, value] of pairs) {
				for (const watched of sources) {
					expect(holds(negative, value, watched)).toBe(!holds(positive, value, watched));
				}
			}
		});
	});
	describe('is_empty operator', () => {
		test('should return true for empty values', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'optional',
					operator: 'is_empty',
					value: null,
					$type: 'show',
				},
			];

			const testCases = ['', null, undefined];

			for (const testValue of testCases) {
				const result = evaluate({
					constraints,
					fieldValues: { optional: testValue },
				});
				expect(result.shouldShow).toBe(true);
			}
		});

		test('should return true for empty arrays', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'items',
					operator: 'is_empty',
					value: null,
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { items: [] },
			});

			expect(result.shouldShow).toBe(true);
		});

		test('holds for an empty plain object, and not for a Date or a filled object', () => {
			const constraints: ConstraintLogic[] = [
				{ field: 'copy', operator: 'is_empty', value: null, $type: 'show' },
			];
			const shown = (copy: unknown) => evaluate({ constraints, fieldValues: { copy } }).shouldShow;

			expect(shown({})).toBe(true);
			expect(shown(new Date(0))).toBe(false);
			expect(shown({ en: 'x' })).toBe(false);
		});

		test('should return false for non-empty arrays', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'items',
					operator: 'is_empty',
					value: null,
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { items: ['item1', 'item2'] },
			});

			expect(result.shouldShow).toBe(false);
		});

		test('should return false for non-empty values', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'optional',
					operator: 'is_empty',
					value: null,
					$type: 'show',
				},
			];

			const testCases = ['text', 1, true, false, 0, { key: 'value' }, ['item']];

			for (const testValue of testCases) {
				const result = evaluate({
					constraints,
					fieldValues: { optional: testValue },
				});
				expect(result.shouldShow).toBe(false);
			}
		});
	});

	describe('is_not_empty operator', () => {
		test('should return true for non-empty values', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'required',
					operator: 'is_not_empty',
					value: null,
					$type: 'show',
				},
			];

			const testCases = ['text', 1, true, { key: 'value' }, ['item']];

			for (const testValue of testCases) {
				const result = evaluate({
					constraints,
					fieldValues: { required: testValue },
				});
				expect(result.shouldShow).toBe(true);
			}
		});

		test('should return true for non-empty arrays', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'items',
					operator: 'is_not_empty',
					value: null,
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { items: ['item1', 'item2'] },
			});

			expect(result.shouldShow).toBe(true);
		});

		test('should return false for empty arrays', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'items',
					operator: 'is_not_empty',
					value: null,
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { items: [] },
			});

			expect(result.shouldShow).toBe(false);
		});

		test('should return false for empty values', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'required',
					operator: 'is_not_empty',
					value: null,
					$type: 'show',
				},
			];

			const testCases = ['', null, undefined];

			for (const testValue of testCases) {
				const result = evaluate({
					constraints,
					fieldValues: { required: testValue },
				});
				expect(result.shouldShow).toBe(false);
			}
		});

		test('treats false and zero as non-empty values', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'quantity',
					operator: 'is_not_empty',
					value: null,
					$type: 'show',
				},
			];

			for (const value of [false, 0]) {
				const result = evaluate({ constraints, fieldValues: { quantity: value } });
				expect(result.shouldShow).toBe(true);
			}
		});
	});

	describe('show constraint', () => {
		test('should show when single show constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'premium',
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { type: 'premium' },
			});

			expect(result.shouldShow).toBe(true);
		});

		test('should hide when single show constraint is not met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'premium',
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { type: 'basic' },
			});

			expect(result.shouldShow).toBe(false);
		});

		test('should show when any of multiple show constraints is met (OR logic)', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'premium',
					$type: 'show',
				},
				{
					field: 'role',
					operator: 'equals',
					value: 'admin',
					$type: 'show',
				},
			];

			const result1 = evaluate({
				constraints,
				fieldValues: { type: 'premium', role: 'user' },
			});
			expect(result1.shouldShow).toBe(true);

			const result2 = evaluate({
				constraints,
				fieldValues: { type: 'basic', role: 'admin' },
			});
			expect(result2.shouldShow).toBe(true);

			const result3 = evaluate({
				constraints,
				fieldValues: { type: 'basic', role: 'user' },
			});
			expect(result3.shouldShow).toBe(false);
		});
	});

	describe('hide constraint', () => {
		test('should hide when hide constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'status',
					operator: 'equals',
					value: 'disabled',
					$type: 'hide',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { status: 'disabled' },
			});

			expect(result.shouldShow).toBe(false);
		});

		test('should show when hide constraint is not met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'status',
					operator: 'equals',
					value: 'disabled',
					$type: 'hide',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { status: 'active' },
			});

			expect(result.shouldShow).toBe(true);
		});

		test('should hide when any hide constraint is met even if show constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'premium',
					$type: 'show',
				},
				{
					field: 'status',
					operator: 'equals',
					value: 'disabled',
					$type: 'hide',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { type: 'premium', status: 'disabled' },
			});

			expect(result.shouldShow).toBe(false);
		});
	});

	describe('disable constraint', () => {
		test('should disable when disable constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'locked',
					operator: 'equals',
					value: true,
					$type: 'disable',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { locked: true },
			});

			expect(result.shouldDisable).toBe(true);
		});

		test('should not disable when disable constraint is not met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'locked',
					operator: 'equals',
					value: true,
					$type: 'disable',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { locked: false },
			});

			expect(result.shouldDisable).toBe(false);
		});
	});

	describe('enable constraint', () => {
		test('should disable when enable constraint is not met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'hasPermission',
					operator: 'equals',
					value: true,
					$type: 'enable',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { hasPermission: false },
			});

			expect(result.shouldDisable).toBe(true);
		});

		test('should not disable when enable constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'hasPermission',
					operator: 'equals',
					value: true,
					$type: 'enable',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { hasPermission: true },
			});

			expect(result.shouldDisable).toBe(false);
		});
	});

	describe('require constraint', () => {
		test('should mark as required when require constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'business',
					$type: 'require',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { type: 'business' },
			});

			expect(result.isRequired).toBe(true);
		});

		test('should not mark as required when require constraint is not met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'business',
					$type: 'require',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { type: 'personal' },
			});

			expect(result.isRequired).toBe(false);
		});

		test('should respect baseRequired parameter', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'business',
					$type: 'require',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { type: 'personal' },
				baseRequired: true,
			});

			expect(result.isRequired).toBe(true);
		});

		test('should be required when either baseRequired or constraint is met', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'type',
					operator: 'equals',
					value: 'business',
					$type: 'require',
				},
			];

			const result1 = evaluate({
				constraints,
				fieldValues: { type: 'business' },
				baseRequired: false,
			});
			expect(result1.isRequired).toBe(true);

			const result2 = evaluate({
				constraints,
				fieldValues: { type: 'personal' },
				baseRequired: true,
			});
			expect(result2.isRequired).toBe(true);

			const result3 = evaluate({
				constraints,
				fieldValues: { type: 'business' },
				baseRequired: true,
			});
			expect(result3.isRequired).toBe(true);
		});
	});

	describe('no constraints', () => {
		test('should show field by default when no constraints provided', () => {
			const result = evaluate({
				fieldValues: {},
			});

			expect(result.shouldShow).toBe(true);
		});

		test('should not disable field by default when no constraints provided', () => {
			const result = evaluate({
				fieldValues: {},
			});

			expect(result.shouldDisable).toBe(false);
		});

		test('should respect baseRequired when no constraints provided', () => {
			const result1 = evaluate({
				fieldValues: {},
				baseRequired: false,
			});
			expect(result1.isRequired).toBe(false);

			const result2 = evaluate({
				fieldValues: {},
				baseRequired: true,
			});
			expect(result2.isRequired).toBe(true);
		});
	});

	describe('complex scenarios', () => {
		test('should handle multiple constraints with different actions', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'userType',
					operator: 'equals',
					value: 'premium',
					$type: 'show',
				},
				{
					field: 'status',
					operator: 'not_equals',
					value: 'suspended',
					$type: 'enable',
				},
				{
					field: 'agreeToTerms',
					operator: 'equals',
					value: true,
					$type: 'require',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: {
					userType: 'premium',
					status: 'active',
					agreeToTerms: true,
				},
			});

			expect(result.shouldShow).toBe(true);
			expect(result.shouldDisable).toBe(false);
			expect(result.isRequired).toBe(true);
		});

		test('should handle missing field values gracefully', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'nonexistent',
					operator: 'equals',
					value: 'test',
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: {},
			});

			expect(result.shouldShow).toBe(false);
		});

		test('should handle real-world scenario: conditional budget field', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'inquiryType',
					operator: 'in',
					value: ['sales', 'partnership'],
					$type: 'show',
				},
			];

			const resultSales = evaluate({
				constraints,
				fieldValues: { inquiryType: 'sales' },
			});
			expect(resultSales.shouldShow).toBe(true);

			const resultPartnership = evaluate({
				constraints,
				fieldValues: { inquiryType: 'partnership' },
			});
			expect(resultPartnership.shouldShow).toBe(true);

			const resultSupport = evaluate({
				constraints,
				fieldValues: { inquiryType: 'support' },
			});
			expect(resultSupport.shouldShow).toBe(false);
		});
	});

	describe('edge cases', () => {
		test('should handle undefined operator gracefully', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'test',
					// @ts-expect-error: Testing invalid operator handling
					operator: 'invalid_operator',
					value: 'test',
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { test: 'test' },
			});

			expect(result.shouldShow).toBe(false);
		});

		test('should handle empty constraints array', () => {
			const result = evaluate({
				constraints: [],
				fieldValues: { test: 'value' },
			});

			expect(result.shouldShow).toBe(true);
			expect(result.shouldDisable).toBe(false);
			expect(result.isRequired).toBe(false);
		});

		test('should handle constraints with no matching $type', () => {
			const constraints: ConstraintLogic[] = [
				{
					field: 'test',
					operator: 'equals',
					value: 'value',
					$type: 'show',
				},
			];

			const result = evaluate({
				constraints,
				fieldValues: { test: 'other' },
			});

			expect(result.shouldDisable).toBe(false);
			expect(result.isRequired).toBe(false);
		});
	});
});

describe('constraintHolds', () => {
	test('greater_than reads text that is a number, and refuses text that is not', () => {
		const condition = { field: 'w', operator: 'greater_than', value: 9 } as const;
		expect(constraintHolds(condition, { w: '10' })).toBe(true);
		expect(constraintHolds(condition, { w: 'abc' })).toBe(false);
	});

	test('equals compares lists without order', () => {
		const condition = { field: 'w', operator: 'equals', value: ['a', 'b'] } as const;
		expect(constraintHolds(condition, { w: ['b', 'a'] })).toBe(true);
		expect(constraintHolds(condition, { w: ['b'] })).toBe(false);
	});

	test('a full constraint is accepted and its $type does not change the answer', () => {
		const constraint: ConstraintLogic = { $type: 'hide', field: 'w', operator: 'equals', value: 1 };
		expect(constraintHolds(constraint, { w: 1 })).toBe(true);
		expect(constraintHolds(constraint, { w: 2 })).toBe(false);
	});

	test('field resolves against fieldPath like a constraint of that field: a bare name is a sibling', () => {
		const values = { country: 'top', contacts: [{ email: 'x', country: 'IT' }] };
		const bare = { field: 'country', operator: 'equals', value: 'IT' } as const;
		expect(constraintHolds(bare, values, 'contacts.0.email')).toBe(true);
		expect(constraintHolds(bare, values)).toBe(false);
		expect(constraintHolds({ ...bare, field: '$.country' }, values, 'contacts.0.email')).toBe(false);
		expect(constraintHolds({ ...bare, field: '$.country', value: 'top' }, values, 'contacts.0.email')).toBe(true);
	});

	test.each<[ConstraintLogic['operator'], unknown, unknown]>([
		['equals', 3, 3],
		['equals', 3, '3'],
		['equals', ['a', 'b'], ['b', 'a']],
		['greater_than', 9, '10'],
		['greater_than', 9, 'abc'],
		['in', ['a', 'b'], 'a'],
		['contains', 'x', ['x', 'y']],
		['is_empty', undefined, ''],
		['is_not_empty', undefined, ''],
	])('%s %j against %j agrees with the form deciding a show constraint', (operator, value, answer) => {
		const constraint = { $type: 'show', field: 'w', operator, value } as ConstraintLogic;
		const step = { elements: [{ id: 'p', name: 'p', constraints: [constraint] }] };
		const hidden = resolveParticipation([step], { w: answer }).fields.p.hidden;
		expect(constraintHolds(constraint, { w: answer })).toBe(!hidden);
	});
});
