import { describe, expect, test } from 'vitest';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { issuePath } from '@/engine/submission-schema';
import { validateFormValues } from '@/engine/value-validation';
import { CheckboxGroupElementContract } from '@/default-elements';
import { createDebounceScope } from '@/lib/debounce';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';

/** A field whose value is a list of numbers held to at most three, as a value schema of the form `z.maxLength` writes it. */
const capped = defineInput({
	$type: 'capped',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('capped') }),
	metadata: { name: 'Capped', category: 'input' },
	value: () => z.array(z.number()).check(z.maxLength(3)),
	render: () => null,
});

const engine = createFormEngine({ elements: [capped, { ...CheckboxGroupElementContract, render: () => null }] });
const options = [{ value: 'a', label: 'A' }];
const oversized = (item: unknown) => Array.from({ length: 10_000 }, () => item);

const configOf = (element: Record<string, unknown>) =>
	engine.validateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements: [element] }] });

const submissionIssues = (element: Record<string, unknown>, values: Record<string, unknown>) =>
	(
		engine.submissionSchema(configOf(element))['~standard'].validate(values) as {
			issues?: StandardSchemaV1.Issue[];
		}
	).issues ?? [];

const fieldIssues = async (element: Record<string, unknown>, values: Record<string, unknown>) =>
	(
		await validateFormValues({
			steps: configOf(element).steps,
			values,
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		})
	).issues;

/**
 * GHSA-mrhx-c7xc-m3w5: through Zod 4.6.5 a list longer than its `maxLength`, whose items all fail, reports an issue for
 * every item, so a large submission exhausts memory. From 4.6.6 the size check runs first and reports one issue at the list.
 */
describe('a list of 10,000 items that all fail', () => {
	test('a value schema with a maximum reports one issue at the list, not one per item', () => {
		const issues = submissionIssues({ $type: 'capped', name: 'n' }, { n: oversized('x') });

		expect(issues.map(issuePath)).toEqual(['n']);
	});

	test('the maxItems rule of a checkbox group reports one issue at the field', async () => {
		const element = { $type: 'checkbox-group', name: 'n', options, rules: [{ $type: 'maxItems', value: 3 }] };

		expect(await fieldIssues(element, { n: oversized('x') })).toEqual({
			n: [{ type: 'maxItems', params: { maxItems: 3 }, severity: 'error' }],
		});
	});

	test('a checkbox group with no maximum reports one value mismatch at the field, not one per item', async () => {
		const element = { $type: 'checkbox-group', name: 'n', options };

		expect(await fieldIssues(element, { n: oversized('x') })).toEqual({
			n: [{ type: 'valueMismatch', severity: 'error' }],
		});
	});
});
