import { describe, expect, test } from 'vitest';
import { checkSignup, submissionJsonSchema } from './submission-schema';

describe('the submission JSON Schema of the form-state page', () => {
	test('lists the keys and types, and carries no rule of a field', () => {
		expect(submissionJsonSchema).toEqual({
			type: 'object',
			properties: {
				email: { type: 'string' },
				code: { type: 'string' },
				buyer: { type: 'string' },
				vat: { anyOf: [{ type: 'string' }, { const: '' }, { const: null }] },
			},
			required: ['email', 'code', 'buyer'],
			additionalProperties: false,
		});
	});

	test('the rules it leaves out refuse values the schema accepts', async () => {
		const { issues } = await checkSignup({ email: 'not-an-email', code: 'a', buyer: 'company' });
		expect(
			Object.fromEntries(Object.entries(issues).map(([path, found]) => [path, found.map(({ type }) => type)])),
		).toEqual({
			email: ['email'],
			code: ['minLength', 'pattern'],
			vat: ['required'],
		});
	});

	test('accepts values that pass every rule', async () => {
		expect((await checkSignup({ email: 'a@b.co', code: 'ABC123', buyer: 'person' })).issues).toEqual({});
	});
});
