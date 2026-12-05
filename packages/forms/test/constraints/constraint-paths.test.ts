import { describe, expect, test } from 'vitest';
import { evaluateConstraints, resolveConstraintPath, resolveConstraintPaths } from '@/constraints';
import type { ConstraintLogic } from '@/schemas';

const showWhenBusiness: ConstraintLogic[] = [
	{ field: 'accountType', operator: 'equals', value: 'business', $type: 'show' },
];

describe('resolveConstraintPath', () => {
	test('scopes a sibling to the array row that declares it', () => {
		expect(resolveConstraintPath('accountType', 'contacts.0.email')).toBe('contacts.0.accountType');
		expect(resolveConstraintPath('accountType', 'contacts.12.email')).toBe('contacts.12.accountType');
	});

	test('anchors a reference that starts with $. at the form root, wherever it is written', () => {
		expect(resolveConstraintPath('$.country', 'address.street')).toBe('country');
		expect(resolveConstraintPath('$.country', 'contacts.0.email')).toBe('country');
		expect(resolveConstraintPath('$.billing.country', 'contacts.0.email')).toBe('billing.country');
		expect(resolveConstraintPath('$.country')).toBe('country');
	});

	test('reads a root field from inside an array row through the $. anchor', () => {
		const constraints: ConstraintLogic[] = [
			{ field: '$.mode', operator: 'equals', value: 'lock', $type: 'disable' },
		];
		const values = { mode: 'lock', contacts: [{ email: '' }] };

		expect(evaluateConstraints({ constraints, values, fieldPath: 'contacts.0.email' }).shouldDisable).toBe(true);
		expect(resolveConstraintPaths(constraints, 'contacts.0.email')).toEqual(['mode']);
	});

	test('scopes a sibling to the object that declares it', () => {
		expect(resolveConstraintPath('country', 'address.street')).toBe('address.country');
	});

	test('leaves a top-level field at the root', () => {
		expect(resolveConstraintPath('accountType', 'email')).toBe('accountType');
		expect(resolveConstraintPath('accountType', undefined)).toBe('accountType');
	});

	test('treats a dotted constraint field as absolute', () => {
		expect(resolveConstraintPath('billing.accountType', 'contacts.0.email')).toBe('billing.accountType');
	});

	test('addresses a scalar array item by its own path', () => {
		expect(resolveConstraintPath('label', 'tags.0')).toBe('tags.0.label');
	});
});

describe('resolveConstraintPaths', () => {
	test('preserves declaration order so subscribers can zip values back by index', () => {
		const constraints: ConstraintLogic[] = [
			{ field: 'b', operator: 'equals', value: 1, $type: 'show' },
			{ field: 'a', operator: 'equals', value: 2, $type: 'show' },
		];

		expect(resolveConstraintPaths(constraints, 'items.3.name')).toEqual(['items.3.b', 'items.3.a']);
	});
});

describe('evaluateConstraints', () => {
	test('reads the declaring row, not the first row', () => {
		const values = {
			contacts: [
				{ accountType: 'personal', email: '' },
				{ accountType: 'business', email: '' },
			],
		};

		expect(
			evaluateConstraints({ constraints: showWhenBusiness, values, fieldPath: 'contacts.0.email' }).shouldShow,
		).toBe(false);
		expect(
			evaluateConstraints({ constraints: showWhenBusiness, values, fieldPath: 'contacts.1.email' }).shouldShow,
		).toBe(true);
	});

	test('reads a sibling inside the declaring object', () => {
		const values = { address: { country: 'it', vat: '' }, country: 'us' };
		const constraints: ConstraintLogic[] = [{ field: 'country', operator: 'equals', value: 'it', $type: 'show' }];

		expect(evaluateConstraints({ constraints, values, fieldPath: 'address.vat' }).shouldShow).toBe(true);
	});

	test('an absent path evaluates as undefined rather than throwing', () => {
		expect(evaluateConstraints({ constraints: showWhenBusiness, values: {} }).shouldShow).toBe(false);
	});

	test('reads a list field with contains, whatever else is chosen, and never unwraps one item for equals', () => {
		const contains: ConstraintLogic[] = [
			{ field: 'interests', operator: 'contains', value: 'sports', $type: 'show' },
		];
		const equals: ConstraintLogic[] = [{ field: 'interests', operator: 'equals', value: 'sports', $type: 'show' }];

		expect(evaluateConstraints({ constraints: contains, values: { interests: ['sports'] } }).shouldShow).toBe(true);
		expect(evaluateConstraints({ constraints: contains, values: { interests: ['music'] } }).shouldShow).toBe(false);
		expect(
			evaluateConstraints({ constraints: contains, values: { interests: ['sports', 'music'] } }).shouldShow,
		).toBe(true);
		expect(evaluateConstraints({ constraints: equals, values: { interests: ['sports'] } }).shouldShow).toBe(false);
	});

	test('reports disable and require alongside visibility', () => {
		const values = { accountType: 'business' };
		const constraints: ConstraintLogic[] = [
			{ field: 'accountType', operator: 'equals', value: 'business', $type: 'require' },
			{ field: 'accountType', operator: 'equals', value: 'personal', $type: 'disable' },
		];

		expect(evaluateConstraints({ constraints, values })).toEqual({
			shouldShow: true,
			shouldDisable: false,
			isRequired: true,
		});
	});

	test('keeps a base-required field required when no constraint requires it', () => {
		expect(evaluateConstraints({ constraints: showWhenBusiness, values: {}, baseRequired: true }).isRequired).toBe(
			true,
		);
	});
});
