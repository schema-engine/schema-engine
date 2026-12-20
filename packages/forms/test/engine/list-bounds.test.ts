import { beforeEach, describe, expect, test } from 'vitest';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { MAX_LIST_ISSUES, issuePath } from '@/engine/submission-schema';
import { planFormValidation, runValidationPlan, validateFormValues } from '@/engine/value-validation';
import { ArrayElementContract, CheckboxGroupElementContract, InputElementContract } from '@/default-elements';
import { withJsonSchema } from '@/json-schema';
import { createDebounceScope } from '@/lib/debounce';
import { BaseFieldSchema } from '@/schemas/base-field';
import { createFormStateContainer } from '@/state-container/create-form-state-container';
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

/** Aborted by `tallied` when it checks its first item, for a test of a run that is overtaken. */
let overtaken: AbortController | undefined;

/** An input whose value schema counts the items it was asked to check and accepts them all. */
const tallied = defineInput({
	$type: 'tallied',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('tallied') }),
	metadata: { name: 'Tallied', category: 'input' },
	value: () =>
		z.string().check(
			z.refine(() => {
				checked += 1;
				overtaken?.abort();
				return true;
			}),
		),
	render: () => null,
});

/** A list of numbers with no maximum, which Zod checks item by item. */
const open = defineInput({
	$type: 'open',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('open') }),
	metadata: { name: 'Open', category: 'input' },
	value: () => z.array(z.number()),
	render: () => null,
});

const engine = createFormEngine({
	elements: [ArrayElementContract, CheckboxGroupElementContract, InputElementContract, counted, tallied, open].map(
		(contract) => ({ ...contract, render: () => null }),
	),
});

const list = (
	bounds: Record<string, unknown> = {},
	child: Record<string, unknown> = { $type: 'counted', name: 'item' },
) => ({
	$type: 'arrayElements',
	name: 'n',
	...bounds,
	elements: [child],
});
/** A list `o` of rows that each hold a list `i` of one failing item. */
const nested = {
	$type: 'arrayElements',
	name: 'o',
	elements: [
		{ $type: 'input', name: 'label' },
		{ $type: 'arrayElements', name: 'i', elements: [{ $type: 'counted', name: 'item' }] },
	],
};
const nestedRows = (count: number) => Array.from({ length: count }, () => ({ label: 'ok', i: ['x'] }));
const warns = { $type: 'input', name: 'item', rules: [{ $type: 'minLength', value: 5, severity: 'warning' }] };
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
const firstRows = (count: number, at = 'n') => Array.from({ length: count }, (_, index) => `${at}.${index}`);

beforeEach(() => {
	checked = 0;
	overtaken = undefined;
});

describe('the submission schema of a list', () => {
	test('a list past its bound reports that bound alone and reads no row', () => {
		const issues = submit(list({ maxItems: 3 }), { n: rows(10_000) });

		expect(issues?.map((issue) => [issuePath(issue), issue.message])).toEqual([['n', 'Expected at most 3 items']]);
		expect(checked).toBe(0);
	});

	test('a list exactly at its bound reports every failing row', () => {
		const issues = submit(list({ maxItems: 3 }), { n: rows(3) }) ?? [];

		expect(issues.map(issuePath)).toEqual(firstRows(3));
	});

	test('a list within its bound reports the first rows that fail, then how many it did not check', () => {
		const issues = submit(list(), { n: rows(10_000) }) ?? [];

		expect(issues).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(checked).toBe(MAX_LIST_ISSUES);
		expect(issues.slice(0, MAX_LIST_ISSUES).map(issuePath)).toEqual(firstRows(MAX_LIST_ISSUES));
		expect(issues.at(-1)).toEqual({ message: '9950 more items are not checked', path: ['n'] });
	});

	test('the limit is 50 failing rows: 50 report every one, 51 add the one that says one was left out', () => {
		expect(submit(list(), { n: rows(MAX_LIST_ISSUES) })).toHaveLength(MAX_LIST_ISSUES);
		expect(submit(list(), { n: rows(MAX_LIST_ISSUES + 1) })?.at(-1)?.message).toBe('1 more items are not checked');
	});

	test('a row with two failing fields counts once toward the limit', () => {
		const pairs = {
			$type: 'arrayElements',
			name: 'n',
			elements: [
				{ $type: 'counted', name: 'a' },
				{ $type: 'counted', name: 'b' },
			],
		};
		const issues = submit(pairs, { n: Array.from({ length: 60 }, () => ({ a: 'x', b: 'x' })) }) ?? [];

		expect(issues).toHaveLength(2 * MAX_LIST_ISSUES + 1);
		expect(issues.at(-1)).toEqual({ message: '10 more items are not checked', path: ['n'] });
	});

	test('a list with a few failing rows reports every one of them', () => {
		const issues = submit(list(), { n: rows(3) }) ?? [];

		expect(issues.map(issuePath)).toEqual(firstRows(3));
		expect(checked).toBe(3);
	});

	test('the issues of a list inside the rows of another count against the outer list', () => {
		const issues = submit(nested, { o: nestedRows(10_000) }) ?? [];

		expect(issues).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(checked).toBeLessThan(2 * MAX_LIST_ISSUES);
	});

	test('partial checks every row, as it did: the defaults of a form are its own', () => {
		const issues = submit(list({ maxItems: 3 }), { n: rows(200) }, true) ?? [];

		expect(issues.map(issuePath)).toEqual(firstRows(200));
		expect(issues.map(issuePath)).not.toContain('n');
	});

	test('partial keeps zod text for a list of choices, as it did', () => {
		const choices = { $type: 'checkbox-group', name: 'n', options: [{ value: 'a', label: 'A' }] };

		expect(submit(choices, { n: ['x', 'y'] }, true)?.map(issuePath)).toEqual(['n', 'n']);
		expect(
			submit(choices, { n: ['x', 'y'] }, true)?.every((issue) => issue.message !== 'Expected at most 1 choices'),
		).toBe(true);
	});

	test('a list of choices longer than its options is one issue, and its items are not checked', () => {
		const choices = {
			$type: 'checkbox-group',
			name: 'n',
			options: ['a', 'b', 'c'].map((value) => ({ value, label: value })),
		};

		expect(submit(choices, { n: rows(10_000) })?.map((issue) => [issuePath(issue), issue.message])).toEqual([
			['n', 'Expected at most 3 choices'],
		]);
		expect(submit(choices, { n: ['a', 'x', 'y'] })?.map(issuePath)).toEqual(['n.1', 'n.2']);
		expect(submit(choices, { n: ['a', 'b'] })).toBeUndefined();
		expect(
			JSON.stringify(
				withJsonSchema(engine.submissionSchema(configOf(choices)))['~standard'].jsonSchema.input({
					target: 'draft-2020-12',
				}),
			),
		).not.toContain('maxItems');
	});

	test('a list of items with no maximum reports the first issues of its items, then how many it did not list', () => {
		const issues = submit({ $type: 'open', name: 'n' }, { n: rows(10_000) }) ?? [];

		expect(issues).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(issues.at(-1)).toEqual({ message: '9950 more issues are not listed', path: ['n'] });
	});
});

describe('validateFormValues of a list', () => {
	test('a list past its bound reports its own rule alone and reads no row', async () => {
		const issues = await validate(list({ maxItems: 3 }), { n: rows(10_000) });

		expect(Object.keys(issues)).toEqual(['n']);
		expect(issues.n?.map((issue) => issue.type)).toEqual(['maxItems']);
		expect(checked).toBe(0);
	});

	test('a list within its bound reports the first rows that fail, then how many it left out, and stops reading', async () => {
		const issues = await validate(list(), { n: rows(10_000) });

		expect(Object.keys(issues).sort()).toEqual(['n', ...firstRows(MAX_LIST_ISSUES)].sort());
		expect(issues.n).toEqual([
			{ type: 'rowsNotReported', params: { count: 10_000 - MAX_LIST_ISSUES }, severity: 'error' },
		]);
		expect(checked).toBeLessThan(500);
	});

	test('the limit is 50 failing rows: 50 report every one, 51 add the one that says one was left out', async () => {
		expect(Object.keys(await validate(list(), { n: rows(MAX_LIST_ISSUES) }))).toHaveLength(MAX_LIST_ISSUES);
		expect((await validate(list(), { n: rows(MAX_LIST_ISSUES + 1) })).n).toEqual([
			{ type: 'rowsNotReported', params: { count: 1 }, severity: 'error' },
		]);
	});

	test('a list with a few failing rows reports every one of them', async () => {
		const issues = await validate(list(), { n: rows(3) });

		expect(Object.keys(issues)).toEqual(firstRows(3));
	});

	test('a list exactly at its bound reports every failing row', async () => {
		const issues = await validate(list({ maxItems: 3 }), { n: rows(3) });

		expect(Object.keys(issues)).toEqual(firstRows(3));
	});

	test('rows that only advise do not count toward the limit, and what is left out of them advises too', async () => {
		const issues = await validate(list({}, warns), { n: rows(60) });

		expect(Object.keys(issues)).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(issues.n).toEqual([{ type: 'rowsNotReported', params: { count: 10 }, severity: 'warning' }]);
		expect(Object.values(issues).every((found) => found.every((issue) => issue.severity === 'warning'))).toBe(true);
	});

	test('a failing row after rows that only advise is still reported', async () => {
		const values = [...rows(60).map(() => 'abcdef'), 'x'];
		const issues = await validate(list({}, warns), { n: values });

		expect(Object.keys(issues)).toEqual(['n.60']);
	});

	test('the issues of a list inside the rows of another count against the outer list', async () => {
		const issues = await validate(nested, { o: nestedRows(10_000) });

		expect(Object.keys(issues)).toHaveLength(MAX_LIST_ISSUES + 1);
		expect(issues.o).toEqual([
			{ type: 'rowsNotReported', params: { count: 10_000 - MAX_LIST_ISSUES }, severity: 'error' },
		]);
		expect(checked).toBeLessThan(500);
	});

	test('a list of choices longer than its options is one value mismatch', async () => {
		const choices = { $type: 'checkbox-group', name: 'n', options: [{ value: 'a', label: 'A' }] };

		expect(await validate(choices, { n: rows(10_000) })).toEqual({
			n: [{ type: 'valueMismatch', severity: 'error' }],
		});
	});
});

describe('the form state container with a list past what a validation reports', () => {
	const config = configOf(list());
	const start = (count: number) => {
		const store = createFormStateContainer({ config, registry: engine.validations, defaults: { n: rows(count) } });
		return store;
	};

	test('a row left out keeps the error it had', async () => {
		const store = start(60);
		expect(await store.validate(['n.55'])).toEqual({ outcome: 'invalid' });
		const before = store.getSnapshot().errors['n.55'];
		expect(before).toBeDefined();

		expect(await store.submit()).toMatchObject({ outcome: 'invalid' });

		expect(store.getSnapshot().errors['n.55']).toEqual(before);
		expect(store.getSnapshot().errors['n.0']).toBeDefined();
		expect(store.getSnapshot().errors.n).toBeDefined();
	});

	test('the submission is blocked by the issue at the list, though only 50 rows are listed', async () => {
		const store = start(60);

		expect(await store.submit()).toMatchObject({ outcome: 'invalid' });
		expect(Object.keys(store.getSnapshot().errors)).toHaveLength(MAX_LIST_ISSUES + 1);
	});

	test('a row that now only advises clears the error it had, though its list has 50 rows that advise', async () => {
		const required = {
			$type: 'input',
			name: 'item',
			rules: [{ $type: 'required' }, { $type: 'minLength', value: 5, severity: 'warning' }],
		};
		const store = createFormStateContainer({
			config: configOf(list({}, required)),
			registry: engine.validations,
			defaults: { n: rows(60).map((value, index) => (index === 55 ? '' : value)) },
		});
		await store.validate(['n.55']);
		expect(store.getSnapshot().errors['n.55']).toBeDefined();

		store.setValue('n.55', 'x');

		expect(await store.submit()).toMatchObject({ outcome: 'passed' });
		expect(store.getSnapshot().errors['n.55']).toBeUndefined();
	});

	test('rows that only advise do not block the submission', async () => {
		const advised = createFormStateContainer({
			config: configOf(list({}, warns)),
			registry: engine.validations,
			defaults: { n: rows(60) },
		});

		expect(await advised.submit()).toMatchObject({ outcome: 'passed' });
	});
});

describe('runValidationPlan once its signal aborts', () => {
	test('starts no later batch of rows', async () => {
		const controller = new AbortController();
		overtaken = controller;
		const values = { n: rows(1000) };
		const { steps } = configOf(list({}, { $type: 'tallied', name: 'item' }));
		const plan = planFormValidation({ steps, values });
		const first = checked;

		await runValidationPlan(plan, {
			registry: engine.validations,
			debounceScope: createDebounceScope(),
			signal: controller.signal,
		});

		expect(checked - first).toBeLessThanOrEqual(200);
	});
});
