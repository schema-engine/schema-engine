import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { defaultElementContracts } from '@/default-elements';
import { generateFormConfigSchema } from '@/json-schema';

const engine = createFormEngine({
	elements: defaultElementContracts.all().map((contract) => ({ ...contract, render: () => null })),
});

const input = { $type: 'input', name: 'field' };

const issuesOf = (config: unknown) => {
	const result = engine.safeValidateForm(config);
	return result.success ? [] : result.issues.map(({ path, code, params }) => ({ path, code, params }));
};

describe('the form and its steps', () => {
	test('refuse a key they do not declare, each at the key', () => {
		expect(
			issuesOf({
				id: 'f',
				screens: [{ id: 'welcome' }],
				steps: [
					{ id: 'one', title: 'One', layout: 'wide', elements: [input] },
					{ id: 'two', title: 'Two', elements: [input], other: 1 },
				],
			}),
		).toEqual([
			{ path: ['steps', 0, 'layout'], code: 'forms/unknown-step-key', params: { key: 'layout' } },
			{ path: ['steps', 1, 'other'], code: 'forms/unknown-step-key', params: { key: 'other' } },
			{ path: ['screens'], code: 'forms/unknown-root-key', params: { key: 'screens' } },
		]);
	});

	test('take every key they declare', () => {
		expect(
			issuesOf({
				id: 'f',
				title: 'Form',
				validationMode: 'onChange',
				payload: { a: 1 },
				steps: [{ id: 's', title: 'S', description: 'D', className: 'c', elements: [input] }],
			}),
		).toEqual([]);
	});

	test.each(['input', 'output'] as const)('are closed in the JSON Schema of the %s mode', (io) => {
		const schema = generateFormConfigSchema(engine, { io }) as {
			additionalProperties?: unknown;
			properties: { steps: { items: { additionalProperties?: unknown } } };
		};

		expect(schema.additionalProperties).toBe(false);
		expect(schema.properties.steps.items.additionalProperties).toBe(false);
	});
});
