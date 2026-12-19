import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { defaultElementContracts } from '@/default-elements';
import { generateJSONSchemaCollection, withJsonSchema } from '@/json-schema';

const engine = createFormEngine({
	elements: defaultElementContracts.all().map((contract) => ({ ...contract, render: () => null })),
});

const form = (...elements: unknown[]) => ({ id: 'f', steps: [{ id: 's', title: 'S', elements }] });

const issuesOf = (...elements: unknown[]) => {
	const result = engine.safeValidateForm(form(...elements));
	return result.success ? [] : result.issues.map(({ path, code }) => ({ path, code }));
};

describe('the name of an element', () => {
	test('is optional on a static element, at the top and inside a container', () => {
		expect(
			issuesOf(
				{ $type: 'submission-alert' },
				{ $type: 'submit', label: 'Send' },
				{
					$type: 'fieldSet',
					name: 'address',
					elements: [{ $type: 'input', name: 'city' }, { $type: 'submission-alert' }],
				},
			),
		).toEqual([]);
	});

	test('is still taken by a static element', () => {
		const config = engine.validateForm(form({ $type: 'submit', name: 'intent', label: 'Send' }));

		expect(config.steps[0]?.elements[0]).toMatchObject({ $type: 'submit', name: 'intent' });
	});

	test('is still required on an input and a container', () => {
		expect(
			issuesOf({ $type: 'input' }, { $type: 'fieldSet', elements: [{ $type: 'input', name: 'city' }] }),
		).toEqual([
			expect.objectContaining({ path: ['steps', 0, 'elements', 0, 'name'] }),
			expect.objectContaining({ path: ['steps', 0, 'elements', 1, 'name'] }),
		]);
	});

	test('leaves a static element without one out of the submission', () => {
		const config = engine.validateForm(form({ $type: 'input', name: 'city' }, { $type: 'submission-alert' }));
		const schema = withJsonSchema(engine.submissionSchema(config))['~standard'].jsonSchema.input({
			target: 'draft-2020-12',
		}) as {
			properties: Record<string, unknown>;
		};

		expect(Object.keys(schema.properties)).toEqual(['city']);
	});

	test('is required in the JSON Schema of an input and a container, and not of a static element', () => {
		const { schemas } = generateJSONSchemaCollection(engine) as {
			schemas: Record<string, { required?: string[] }>;
		};

		expect(schemas['element:input']?.required).toContain('name');
		expect(schemas['element:fieldSet']?.required).toContain('name');
		expect(schemas['element:submit']?.required).not.toContain('name');
		expect(schemas['element:submission-alert']?.required).not.toContain('name');
	});
});

describe('an element with constraints', () => {
	const hide = [{ $type: 'hide', field: 'city', operator: 'equals', value: 'x' }];
	const city = { $type: 'input', name: 'city' };

	test('is refused without a name and an id, as its constraints could never apply', () => {
		const result = engine.safeValidateForm(form(city, { $type: 'submit', label: 'Send', constraints: hide }));

		expect(result.success ? [] : result.issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'constraints'],
				code: 'forms/constraints-without-key',
				params: { type: 'submit' },
				message: expect.stringContaining('give it an id'),
			},
		]);
	});

	test('is refused inside a fieldset, and with an empty name', () => {
		expect(
			issuesOf(
				{
					$type: 'fieldSet',
					name: 'address',
					elements: [city, { $type: 'submission-alert', constraints: hide }],
				},
				{ ...city, name: '', constraints: hide },
			),
		).toEqual([
			{ path: ['steps', 0, 'elements', 0, 'elements', 1, 'constraints'], code: 'forms/constraints-without-key' },
			{ path: ['steps', 0, 'elements', 1, 'constraints'], code: 'forms/constraints-without-key' },
		]);
	});

	test('is valid with an id or a name', () => {
		expect(
			issuesOf(
				city,
				{ $type: 'submit', id: 'send', constraints: hide },
				{ $type: 'submit', name: 'intent', constraints: hide },
				{ $type: 'input', name: 'street', constraints: hide },
				{
					$type: 'fieldSet',
					name: 'address',
					elements: [city, { $type: 'submission-alert', id: 'status', constraints: hide }],
				},
			),
		).toEqual([]);
	});
});
