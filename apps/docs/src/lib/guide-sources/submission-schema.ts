import { createDebounceScope, validateFormValues } from '@schema-engine/forms';
import { withJsonSchema } from '@schema-engine/forms/json-schema';
import { engine } from './engine';

const signup = engine.validateForm({
	id: 'signup',
	steps: [
		{
			id: 'main',
			title: 'Sign up',
			elements: [
				{ $type: 'input', id: 'email', name: 'email', rules: [{ $type: 'required' }, { $type: 'email' }] },
				{
					$type: 'input',
					id: 'code',
					name: 'code',
					rules: [
						{ $type: 'required' },
						{ $type: 'minLength', value: 6 },
						{ $type: 'pattern', value: '^[A-Z0-9]+$' },
					],
				},
				{ $type: 'input', id: 'buyer', name: 'buyer', rules: [{ $type: 'required' }] },
				{
					$type: 'input',
					id: 'vat',
					name: 'vat',
					constraints: [{ $type: 'show', field: 'buyer', operator: 'equals', value: 'company' }],
					rules: [{ $type: 'required' }],
				},
			],
		},
	],
});

/** What an OpenAPI document or an agent tool is given: keys and types, not the field rules. */
export const submissionJsonSchema = withJsonSchema(engine.submissionSchema(signup))['~standard'].jsonSchema.input({
	target: 'draft-2020-12',
});

/** The check a server runs on values it receives: the same rules the form applies, by field path. */
export const checkSignup = (values: Record<string, unknown>) =>
	validateFormValues({
		steps: signup.steps,
		values,
		registry: engine.validations,
		debounceScope: createDebounceScope(),
	});
