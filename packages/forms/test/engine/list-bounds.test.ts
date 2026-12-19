import { beforeEach, describe, expect, test } from 'vitest';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { MAX_LIST_ISSUES, issuePath } from '@/engine/submission-schema';
import { validateFormValues } from '@/engine/value-validation';
import { ArrayElementContract, CheckboxGroupElementContract } from '@/default-elements';
import { createDebounceScope } from '@/lib/debounce';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';

/** How many items the value schema of `counted` was asked to check. */
let checked = 0;
const counted = defineInput({
	$type: 'counted',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('counted') }),
	metadata: { name: 'Counted', category: 'input' },
	value: () =>
		z.string().check(
			z.refine(() => {
				checked += 1;
				return false;
			}),
		),
	render: () => null,
});

const engine = createFormEngine({
	elements: [ArrayElementContract, CheckboxGroupElementContract, counted].map((contract) => ({
		...contract,
		render: () => null,
	})),
});

const list = (bounds: Record<string, unknown> = {}) => ({
	$type: 'arrayElements',
	name: 'n',
	...bounds,
	elements: [{ $type: 'counted', name: 'item' }],
});
const configOf = (element: Record<string, unknown>) =>
	engine.validateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements: [element] }] });
const rows = (count: number) => Array.from({ length: count }, () => 'x');

const submit = (element: Record<string, unknown>, values: Record<string, unknown>, partial = false) => {
	const schema = engine.submissionSchema(configOf(element));
	return ((partial ? schema.partial : schema)['~standard'].validate(values) as { issues?: StandardSchemaV1.Issue[] })
		.issues;
};
const validate = async (element: Record<string, unknown>, values: Record<string, unknown>) =>
	(
		await validateFormValues({
			steps: configOf(element).steps,
			values,
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		})
	).issues;

beforeEach(() => {
	checked = 0;
});

describe('the submission schema of a list', () => {
	test('a list past its bound reports that bound alone and reads no row', () => {
		const issues = submit(list({ maxItems: 3 }), { n: rows(10_000) });

		expect(issues?.map((issue) => [issuePath(issue), issue.message])).toEqual([['n', 'Expected at most 3 items']]);
		expect(checked).toBe(0);
	});

	test('a list within its bound reports the first rows that fail, then how many it did not check', () => {
		const issues = submit(list(), { n: rows(10_000) }) ?? [];

		expect(issues).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(checked).toBe(MAX_LIST_ISSUES);
		expect(issues.slice(0, MAX_LIST_ISSUES).map(issuePath)).toEqual(
			Array.from({ length: MAX_LIST_ISSUES }, (_, index) => `n.${index}`),
		);
		expect(issues.at(-1)).toEqual({ message: '9950 more items are not checked', path: ['n'] });
	});

	test('a list with a few failing rows reports every one of them', () => {
		const issues = submit(list(), { n: rows(3) }) ?? [];

		expect(issues.map(issuePath)).toEqual(['n.0', 'n.1', 'n.2']);
		expect(checked).toBe(3);
	});

	test('partial reads the rows of a list past its bound, as it did, with the same limit', () => {
		const issues = submit(list({ maxItems: 3 }), { n: rows(10_000) }, true) ?? [];

		expect(issues).toHaveLength(MAX_LIST_ISSUES + 1);
	});

	test('a list of choices reports the first issues of its items, then how many it did not list', () => {
		const choices = { $type: 'checkbox-group', name: 'n', options: [{ value: 'a', label: 'A' }] };
		const issues = submit(choices, { n: rows(10_000) }) ?? [];

		expect(issues).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(issues.at(-1)).toEqual({ message: '9950 more issues are not listed', path: ['n'] });
		expect(submit(choices, { n: ['a', 'x', 'y'] })?.map(issuePath)).toEqual(['n.1', 'n.2']);
	});
});

describe('validateFormValues of a list', () => {
	test('a list past its bound reports its own rule alone and reads no row', async () => {
		const issues = await validate(list({ maxItems: 3 }), { n: rows(10_000) });

		expect(Object.keys(issues)).toEqual(['n']);
		expect(issues.n?.map((issue) => issue.type)).toEqual(['maxItems']);
		expect(checked).toBe(0);
	});

	test('a list within its bound reports the rows that fail up to the limit, then how many it left out', async () => {
		const issues = await validate(list(), { n: rows(10_000) });

		expect(Object.keys(issues).sort()).toEqual(
			['n', ...Array.from({ length: MAX_LIST_ISSUES }, (_, index) => `n.${index}`)].sort(),
		);
		expect(issues.n).toEqual([
			{ type: 'rowsNotReported', params: { count: 10_000 - MAX_LIST_ISSUES }, severity: 'error' },
		]);
	});

	test('a list with a few failing rows reports every one of them', async () => {
		const issues = await validate(list(), { n: rows(3) });

		expect(Object.keys(issues)).toEqual(['n.0', 'n.1', 'n.2']);
	});
});
