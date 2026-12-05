import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import {
	ArrayElementContract,
	CheckboxGroupElementContract,
	InputElementContract,
	SelectElementContract,
} from '@/default-elements';
import { defineInput } from '@/types';
import { anyValue } from './any-value';

/** An element whose own schema accepts any key, so only forms' own checks read its constraints. */
const loose = defineInput({
	value: anyValue,
	$type: 'loose',
	schema: z.looseObject({ $type: z.literal('loose'), name: z.string() }),
	metadata: { name: 'Loose', category: 'input' },
	render: () => null,
});

const engine = createFormEngine({
	elements: [
		...[InputElementContract, SelectElementContract, CheckboxGroupElementContract, ArrayElementContract].map(
			(contract) => ({ ...contract, render: () => null }),
		),
		loose,
	],
});

const options = [
	{ value: 'sports', label: 'Sports' },
	{ value: 'music', label: 'Music' },
];
const interests = { $type: 'checkbox-group', name: 'interests', options };
const plan = { $type: 'select', name: 'plan', options };
const email = { $type: 'input', name: 'email' };

const issuesOf = (elements: unknown[], steps: unknown[] = []) => {
	const result = engine.safeValidateForm({
		id: 'f',
		steps: [{ id: 's', title: 'S', elements }, ...steps],
	});
	return result.success ? [] : result.issues.map(({ path, message }) => ({ path, message }));
};

const watching = (constraint: Record<string, unknown>, $type = 'input') => ({
	$type,
	name: 'watcher',
	constraints: [{ $type: 'show', ...constraint }],
});

describe('a constraint value of the wrong kind for its operator', () => {
	test.each([
		['contains', 'in'],
		['not_contains', 'not_in'],
	])("refuses '%s' with a list and names '%s' as the operator for 'is one of'", (operator, replacement) => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator, value: ['sports', 'music'] })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value'],
				message: expect.stringContaining(`use '${replacement}'`),
			},
		]);
	});

	test('refuses it on an element whose own schema does not check constraints', () => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator: 'contains', value: ['sports'] }, 'loose')]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'value'],
				message: expect.stringContaining("use 'in'"),
			},
		]);
	});

	test('refuses it on a step constraint', () => {
		const issues = issuesOf(
			[plan],
			[
				{
					id: 't',
					title: 'T',
					constraints: [{ field: 'plan', operator: 'contains', value: ['sports'], $type: 'show' }],
					elements: [email],
				},
			],
		);

		expect(issues).toEqual([
			{ path: ['steps', 1, 'constraints', 0, 'value'], message: expect.stringContaining("use 'in'") },
		]);
	});

	test.each(['in', 'not_in', 'contains_any', 'contains_all'])("refuses '%s' with one value", (operator) => {
		const issues = issuesOf([interests, watching({ field: 'interests', operator, value: 'sports' })]);

		expect(issues.map(({ path }) => path)).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'value']]);
	});

	test('refuses an operator that does not exist, at the operator', () => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator: 'one_of', value: ['sports'] })]);

		expect(issues.map(({ path }) => path)).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
	});
});

describe('an operator that does not read the kind of value the source field holds', () => {
	test.each([
		['equals', 'sports', "use 'contains'"],
		['not_equals', 'sports', "use 'not_contains'"],
		['in', ['sports'], "'in' reads one value"],
		['not_in', ['sports'], "'not_in' reads one value"],
		['greater_than', 1, "'greater_than' reads one value"],
		['less_than', 1, "'less_than' reads one value"],
	])("refuses '%s' %j on a list field", (operator, value, message) => {
		const issues = issuesOf([interests, watching({ field: 'interests', operator, value })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining(message),
			},
		]);
	});

	test.each([
		['contains_any', ['sports'], "'contains_any' reads a list"],
		['contains_all', ['sports'], "'contains_all' reads a list"],
		['equals', ['sports'], "use 'in'"],
		['not_equals', ['sports'], "use 'not_in'"],
	])("refuses '%s' %j on a one-value field", (operator, value, message) => {
		const issues = issuesOf([plan, watching({ field: 'plan', operator, value })]);

		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining(message),
			},
		]);
	});

	test.each([
		[interests, 'contains', 'sports'],
		[interests, 'not_contains', 'sports'],
		[interests, 'equals', ['music', 'sports']],
		[interests, 'contains_any', ['sports']],
		[interests, 'contains_all', ['sports', 'music']],
		[interests, 'is_empty', undefined],
		[plan, 'equals', 'sports'],
		[plan, 'in', ['sports', 'music']],
		[email, 'contains', '@example.com'],
		[{ $type: 'loose', name: 'free' }, 'equals', 'anything'],
		[{ $type: 'loose', name: 'free' }, 'contains_any', ['anything']],
	])('accepts %j with %s %j', (source, operator, value) => {
		const field = (source as { name: string }).name;
		expect(issuesOf([source, watching({ field, operator, value })])).toEqual([]);
	});

	test('reads the source of a constraint in an array row next to the field that declares it', () => {
		const contacts = {
			$type: 'arrayElements',
			name: 'contacts',
			initialValues: { topics: [], email: '' },
			elements: [
				{ $type: 'checkbox-group', name: 'topics', options },
				{ ...email, constraints: [{ field: 'topics', operator: 'equals', value: 'sports', $type: 'show' }] },
			],
		};

		expect(issuesOf([contacts])).toEqual([
			{
				path: ['steps', 0, 'elements', 0, 'elements', 1, 'constraints', 0, 'operator'],
				message: expect.stringContaining("use 'contains'"),
			},
		]);
	});

	test('reads an array of rows as a list', () => {
		const tags = { $type: 'arrayElements', name: 'tags', elements: [{ $type: 'input', name: 'tag' }] };

		expect(issuesOf([tags, watching({ field: 'tags', operator: 'contains', value: 'a' })])).toEqual([]);
		expect(
			issuesOf([tags, watching({ field: 'tags', operator: 'in', value: ['a'] })]).map(({ path }) => path),
		).toEqual([['steps', 0, 'elements', 1, 'constraints', 0, 'operator']]);
	});

	test('reads a step constraint against the field of an earlier step', () => {
		const issues = issuesOf(
			[interests],
			[
				{
					id: 't',
					title: 'T',
					constraints: [{ field: 'interests', operator: 'equals', value: 'sports', $type: 'show' }],
					elements: [email],
				},
			],
		);

		expect(issues).toEqual([
			{ path: ['steps', 1, 'constraints', 0, 'operator'], message: expect.stringContaining("use 'contains'") },
		]);
	});
});
